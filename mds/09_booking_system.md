# System Design: Booking System (Uber/Airbnb)

## 1. Introdução

Um **Booking System** permite usuários reservar recursos (carros, quartos, mesas) com matching em tempo real entre oferta e demanda.

**Exemplos:** Uber (ride-hailing), Airbnb (hospedagem), OpenTable (restaurantes)

---

## 2. Requisitos

### Funcionais
1. **Buscar disponibilidade** (por localização, data, filtros)
2. **Fazer reserva** (booking)
3. **Matching em tempo real** (Uber: motorista ↔ passageiro)
4. **Cancelamento** e reembolso
5. **Pagamento** integrado
6. **Avaliações** (ratings & reviews)
7. **Histórico** de reservas

### Não-Funcionais
1. **Baixa Latência**: Matching < 5 segundos
2. **Consistência**: Evitar double booking
3. **Disponibilidade**: 99.99% uptime
4. **Escalabilidade**: Milhões de reservas/dia

---

## 3. Arquitetura (Uber-like)

```mermaid
flowchart TB
    subgraph Clients
        Rider[Rider App]
        Driver[Driver App]
    end
    
    subgraph Services
        LocationService[Location Service]
        MatchingService[Matching Service]
        BookingService[Booking Service]
        PaymentService[Payment Service]
    end
    
    subgraph Storage
        Redis[(Redis<br/>Real-time Locations)]
        PostgreSQL[(PostgreSQL<br/>Bookings)]
        Geospatial[(Geospatial Index<br/>QuadTree/Geohash)]
    end
    
    Rider & Driver --> LocationService
    LocationService --> Redis
    LocationService --> Geospatial
    
    Rider --> MatchingService
    MatchingService --> Geospatial
    MatchingService --> BookingService
    
    BookingService --> PostgreSQL
    BookingService --> PaymentService
```

---

## 4. Geospatial Indexing

### Problema

Como encontrar motoristas próximos eficientemente?

### Solução 1: Geohash

```python
import geohash2

class GeohashIndex:
    def __init__(self, redis_client):
        self.redis = redis_client
    
    def add_driver(self, driver_id, lat, lon):
        # Gerar geohash (precisão 6 ≈ 1.2 km)
        gh = geohash2.encode(lat, lon, precision=6)
        
        # Adicionar ao Redis sorted set
        self.redis.geoadd('drivers', lon, lat, driver_id)
        
        # Também indexar por geohash
        self.redis.sadd(f'geohash:{gh}', driver_id)
    
    def find_nearby_drivers(self, lat, lon, radius_km=5):
        # Buscar usando GEORADIUS
        drivers = self.redis.georadius(
            'drivers',
            lon, lat,
            radius_km,
            unit='km',
            withdist=True,
            sort='ASC'
        )
        
        return drivers
```

### Solução 2: QuadTree

```python
class QuadTree:
    def __init__(self, boundary, capacity=4):
        self.boundary = boundary  # (min_lat, max_lat, min_lon, max_lon)
        self.capacity = capacity
        self.points = []
        self.divided = False
        self.children = []
    
    def insert(self, point):
        if not self.contains(point):
            return False
        
        if len(self.points) < self.capacity:
            self.points.append(point)
            return True
        
        if not self.divided:
            self.subdivide()
        
        for child in self.children:
            if child.insert(point):
                return True
        
        return False
    
    def query_range(self, range_boundary):
        found = []
        
        if not self.intersects(range_boundary):
            return found
        
        for point in self.points:
            if self.point_in_range(point, range_boundary):
                found.append(point)
        
        if self.divided:
            for child in self.children:
                found.extend(child.query_range(range_boundary))
        
        return found
```

---

## 5. Matching Algorithm (Uber)

```python
class RideMatchingService:
    def __init__(self):
        self.geospatial_index = GeohashIndex(redis_client)
    
    def request_ride(self, rider_id, pickup_lat, pickup_lon):
        # 1. Encontrar motoristas próximos (raio 5 km)
        nearby_drivers = self.geospatial_index.find_nearby_drivers(
            pickup_lat, pickup_lon, radius_km=5
        )
        
        # 2. Filtrar motoristas disponíveis
        available_drivers = [
            d for d in nearby_drivers
            if self.is_driver_available(d['driver_id'])
        ]
        
        if not available_drivers:
            return {'status': 'no_drivers_available'}
        
        # 3. Rankear motoristas
        ranked_drivers = self.rank_drivers(
            available_drivers,
            pickup_lat, pickup_lon
        )
        
        # 4. Enviar requisição para melhor motorista
        best_driver = ranked_drivers[0]
        
        ride_request = {
            'ride_id': str(uuid.uuid4()),
            'rider_id': rider_id,
            'driver_id': best_driver['driver_id'],
            'pickup_location': (pickup_lat, pickup_lon),
            'status': 'pending',
            'created_at': datetime.now()
        }
        
        # Salvar no banco
        db.save_ride_request(ride_request)
        
        # Notificar motorista
        self.notify_driver(best_driver['driver_id'], ride_request)
        
        # Timeout: se motorista não aceitar em 30s, tentar próximo
        self.schedule_timeout(ride_request['ride_id'], timeout=30)
        
        return ride_request
    
    def rank_drivers(self, drivers, pickup_lat, pickup_lon):
        """Rankear motoristas por múltiplos fatores"""
        scored_drivers = []
        
        for driver in drivers:
            score = 0
            
            # 1. Distância (peso: 40%)
            distance_score = 1 / (driver['distance'] + 1)
            score += distance_score * 0.4
            
            # 2. Rating do motorista (peso: 30%)
            rating = self.get_driver_rating(driver['driver_id'])
            rating_score = rating / 5.0
            score += rating_score * 0.3
            
            # 3. Taxa de aceitação (peso: 20%)
            acceptance_rate = self.get_acceptance_rate(driver['driver_id'])
            score += acceptance_rate * 0.2
            
            # 4. Tempo desde última corrida (peso: 10%)
            idle_time = self.get_idle_time(driver['driver_id'])
            idle_score = min(idle_time / 3600, 1.0)  # Max 1 hora
            score += idle_score * 0.1
            
            scored_drivers.append({
                **driver,
                'score': score
            })
        
        # Ordenar por score (maior primeiro)
        return sorted(scored_drivers, key=lambda d: d['score'], reverse=True)
```

---

## 6. Prevenção de Double Booking

### Problema

Garantir que um recurso não seja reservado duas vezes simultaneamente.

### Solução: Optimistic Locking

```sql
CREATE TABLE bookings (
    booking_id UUID PRIMARY KEY,
    resource_id UUID NOT NULL,
    user_id BIGINT NOT NULL,
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    version INT DEFAULT 1,  -- Para optimistic locking
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_resource_time ON bookings (
    resource_id, start_time, end_time
) WHERE status != 'cancelled';
```

```python
def create_booking(resource_id, user_id, start_time, end_time):
    try:
        # Verificar disponibilidade
        conflicts = db.query("""
            SELECT * FROM bookings
            WHERE resource_id = ?
            AND status != 'cancelled'
            AND (
                (start_time <= ? AND end_time > ?) OR
                (start_time < ? AND end_time >= ?) OR
                (start_time >= ? AND end_time <= ?)
            )
        """, resource_id, start_time, start_time, end_time, end_time, start_time, end_time)
        
        if conflicts:
            return {'error': 'Resource not available'}
        
        # Criar booking
        booking_id = str(uuid.uuid4())
        db.execute("""
            INSERT INTO bookings (booking_id, resource_id, user_id, start_time, end_time)
            VALUES (?, ?, ?, ?, ?)
        """, booking_id, resource_id, user_id, start_time, end_time)
        
        return {'booking_id': booking_id, 'status': 'confirmed'}
    
    except UniqueViolationError:
        # Conflito detectado pela constraint
        return {'error': 'Resource already booked'}
```

### Solução: Distributed Lock (Redis)

```python
from redis import Redis
import time

class DistributedLock:
    def __init__(self, redis_client):
        self.redis = redis_client
    
    def acquire_lock(self, resource_id, timeout=10):
        lock_key = f"lock:resource:{resource_id}"
        lock_value = str(uuid.uuid4())
        
        # Tentar adquirir lock
        acquired = self.redis.set(
            lock_key,
            lock_value,
            nx=True,  # Apenas se não existir
            ex=timeout  # Expira em 10 segundos
        )
        
        if acquired:
            return lock_value
        return None
    
    def release_lock(self, resource_id, lock_value):
        lock_key = f"lock:resource:{resource_id}"
        
        # Lua script para release atômico
        lua_script = """
        if redis.call("get", KEYS[1]) == ARGV[1] then
            return redis.call("del", KEYS[1])
        else
            return 0
        end
        """
        
        self.redis.eval(lua_script, 1, lock_key, lock_value)

# Uso
lock = DistributedLock(redis_client)

lock_value = lock.acquire_lock(resource_id)
if lock_value:
    try:
        # Criar booking
        create_booking(resource_id, user_id, start_time, end_time)
    finally:
        lock.release_lock(resource_id, lock_value)
else:
    return {'error': 'Resource is being booked by another user'}
```

---

## 7. Pricing (Surge Pricing)

```python
class SurgePricingEngine:
    def calculate_price(self, pickup_location, dropoff_location, time):
        # 1. Calcular distância
        distance_km = calculate_distance(pickup_location, dropoff_location)
        
        # 2. Preço base
        base_price = 5.0
        price_per_km = 2.0
        base_fare = base_price + (distance_km * price_per_km)
        
        # 3. Calcular surge multiplier
        surge_multiplier = self.get_surge_multiplier(pickup_location, time)
        
        # 4. Preço final
        final_price = base_fare * surge_multiplier
        
        return {
            'base_fare': base_fare,
            'surge_multiplier': surge_multiplier,
            'final_price': final_price,
            'currency': 'USD'
        }
    
    def get_surge_multiplier(self, location, time):
        # Fatores que influenciam surge:
        # 1. Demanda vs Oferta
        demand = self.get_demand(location, time)
        supply = self.get_supply(location, time)
        
        demand_supply_ratio = demand / max(supply, 1)
        
        # 2. Horário (rush hour)
        hour = time.hour
        is_rush_hour = (7 <= hour <= 9) or (17 <= hour <= 19)
        
        # 3. Eventos especiais
        has_event = self.check_events(location, time)
        
        # Calcular multiplier
        multiplier = 1.0
        
        if demand_supply_ratio > 2:
            multiplier = 1.5
        elif demand_supply_ratio > 3:
            multiplier = 2.0
        elif demand_supply_ratio > 5:
            multiplier = 3.0
        
        if is_rush_hour:
            multiplier *= 1.2
        
        if has_event:
            multiplier *= 1.5
        
        # Cap máximo
        return min(multiplier, 5.0)
```

---

## 8. State Machine (Ride Lifecycle)

```python
from enum import Enum

class RideStatus(Enum):
    REQUESTED = 'requested'
    DRIVER_ASSIGNED = 'driver_assigned'
    DRIVER_ARRIVING = 'driver_arriving'
    IN_PROGRESS = 'in_progress'
    COMPLETED = 'completed'
    CANCELLED = 'cancelled'

class RideStateMachine:
    TRANSITIONS = {
        RideStatus.REQUESTED: [RideStatus.DRIVER_ASSIGNED, RideStatus.CANCELLED],
        RideStatus.DRIVER_ASSIGNED: [RideStatus.DRIVER_ARRIVING, RideStatus.CANCELLED],
        RideStatus.DRIVER_ARRIVING: [RideStatus.IN_PROGRESS, RideStatus.CANCELLED],
        RideStatus.IN_PROGRESS: [RideStatus.COMPLETED, RideStatus.CANCELLED],
        RideStatus.COMPLETED: [],
        RideStatus.CANCELLED: []
    }
    
    def transition(self, ride_id, new_status):
        ride = db.get_ride(ride_id)
        current_status = RideStatus(ride['status'])
        
        # Verificar se transição é válida
        if new_status not in self.TRANSITIONS[current_status]:
            raise InvalidTransition(
                f"Cannot transition from {current_status} to {new_status}"
            )
        
        # Atualizar status
        db.execute("""
            UPDATE rides
            SET status = ?, updated_at = NOW()
            WHERE ride_id = ?
        """, new_status.value, ride_id)
        
        # Triggers baseados no novo status
        if new_status == RideStatus.COMPLETED:
            self.process_payment(ride_id)
            self.request_rating(ride_id)
        elif new_status == RideStatus.CANCELLED:
            self.process_cancellation_fee(ride_id)
```

---

## 9. Real-time Location Tracking

```python
class LocationTracker:
    def __init__(self, redis_client):
        self.redis = redis_client
    
    def update_driver_location(self, driver_id, lat, lon):
        # Atualizar no Redis Geospatial
        self.redis.geoadd('drivers:locations', lon, lat, driver_id)
        
        # Atualizar timestamp
        self.redis.hset(f'driver:{driver_id}', 'last_update', time.time())
        
        # Se motorista está em corrida, notificar passageiro
        active_ride = self.get_active_ride(driver_id)
        if active_ride:
            self.notify_rider_location_update(
                active_ride['rider_id'],
                driver_id,
                lat, lon
            )
    
    def get_driver_eta(self, driver_id, destination_lat, destination_lon):
        # Buscar localização atual do motorista
        location = self.redis.geopos('drivers:locations', driver_id)[0]
        
        if not location:
            return None
        
        driver_lon, driver_lat = location
        
        # Calcular distância
        distance_km = calculate_distance(
            driver_lat, driver_lon,
            destination_lat, destination_lon
        )
        
        # Estimar tempo (assumindo velocidade média de 30 km/h)
        avg_speed_kmh = 30
        eta_minutes = (distance_km / avg_speed_kmh) * 60
        
        return {
            'distance_km': distance_km,
            'eta_minutes': eta_minutes,
            'eta_timestamp': datetime.now() + timedelta(minutes=eta_minutes)
        }
```

---

## 10. Escalabilidade

### Sharding Geográfico

```python
def get_region_shard(lat, lon):
    """Dividir mundo em regiões"""
    # Exemplo: dividir por cidade
    if is_in_sao_paulo(lat, lon):
        return 'shard_sao_paulo'
    elif is_in_rio(lat, lon):
        return 'shard_rio'
    # ...
    
    return 'shard_default'

# Cada região tem seu próprio:
# - Database shard
# - Redis instance
# - Matching service instance
```

---

## 11. Perguntas de Entrevista

**1. Como você encontra motoristas próximos eficientemente?**
- Geospatial indexing (Geohash, QuadTree)
- Redis GEORADIUS
- Sharding geográfico

**2. Como você previne double booking?**
- Optimistic locking com version
- Distributed locks (Redis)
- Database constraints (UNIQUE INDEX)

**3. Como você implementa surge pricing?**
- Calcular demanda vs oferta em tempo real
- Fatores: horário, eventos, clima
- Atualizar preços dinamicamente

**4. Como você escala para milhões de usuários?**
- Sharding geográfico
- Cache de localizações (Redis)
- Async processing (Kafka)
- CDN para assets estáticos

---

## Conclusão

Booking System cobre:
- ✅ Geospatial indexing
- ✅ Real-time matching
- ✅ Double booking prevention
- ✅ Dynamic pricing
- ✅ State machines

**Empresas:** Uber, Lyft, Airbnb, OpenTable, DoorDash
