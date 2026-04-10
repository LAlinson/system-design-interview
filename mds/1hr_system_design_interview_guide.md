# System Design Interview - Guia de 1 Hora

## ⏱️ Estrutura de Tempo (60 minutos)

| Fase | Tempo | Atividade |
|------|-------|-----------|
| **1. Requisitos** | 5-8 min | Clarificar problema e escopo |
| **2. Estimativas** | 2-3 min | Calcular escala e capacidade |
| **3. High-Level Design** | 10-12 min | Arquitetura geral |
| **4. Deep Dive** | 20-25 min | Componentes críticos |
| **5. Trade-offs** | 8-10 min | Otimizações e alternativas |
| **6. Q&A** | 5 min | Perguntas finais |

---

## 📋 Fase 1: Requisitos (5-8 min)

### Perguntas Essenciais para Fazer

#### Escopo Funcional
- "Quais são as funcionalidades principais que devemos priorizar?"
- "Há features que podemos deixar de fora do MVP?"
- "Quem são os usuários principais? (B2C, B2B, ambos?)"

#### Escala
- "Quantos usuários ativos esperamos? (DAU/MAU)"
- "Quantas transações/requisições por segundo?"
- "Qual o volume de dados? (registros, storage)"

#### Requisitos Não-Funcionais
- "Qual a latência aceitável? (p50, p99)"
- "Qual o SLA de disponibilidade? (99.9%, 99.99%?)"
- "Consistência forte ou eventual é aceitável?"
- "Há requisitos de compliance? (LGPD, PCI-DSS)"

### Template de Requisitos

```markdown
## Requisitos Funcionais
1. [Feature principal 1]
2. [Feature principal 2]
3. [Feature principal 3]

## Requisitos Não-Funcionais
- Escala: X usuários, Y req/s
- Latência: < Zms (p99)
- Disponibilidade: 99.X%
- Consistência: [Forte/Eventual]
```

---

## 📊 Fase 2: Estimativas (2-3 min)

### Cálculos Rápidos

#### Usuários e Tráfego
```
DAU: 1M usuários
Requests/usuário/dia: 20
Total requests/dia: 20M

Requests/segundo (média): 20M / 86400 = ~230 req/s
Requests/segundo (pico 3x): ~700 req/s
```

#### Storage
```
Registros/dia: 100k
Tamanho médio: 1KB
Storage/dia: 100MB
Storage/ano: 36GB
Storage/5 anos: 180GB
```

#### Bandwidth
```
Request size: 1KB
Response size: 10KB
Bandwidth in: 700 req/s × 1KB = 700KB/s = 5.6 Mbps
Bandwidth out: 700 req/s × 10KB = 7MB/s = 56 Mbps
```

### Números para Memorizar

| Operação | Latência |
|----------|----------|
| L1 cache | 0.5 ns |
| L2 cache | 7 ns |
| RAM | 100 ns |
| SSD | 150 μs |
| HDD | 10 ms |
| Network (mesma DC) | 0.5 ms |
| Network (cross-region) | 150 ms |

---

## 🏗️ Fase 3: High-Level Design (10-12 min)

### Template de Arquitetura

```mermaid
graph TB
    CLIENT[Client]
    CDN[CDN]
    LB[Load Balancer]
    API[API Gateway]
    
    subgraph "Application Layer"
        SVC1[Service 1]
        SVC2[Service 2]
        SVC3[Service 3]
    end
    
    subgraph "Data Layer"
        CACHE[(Cache)]
        DB[(Database)]
        QUEUE[Message Queue]
    end
    
    CLIENT --> CDN
    CDN --> LB
    LB --> API
    API --> SVC1
    API --> SVC2
    API --> SVC3
    
    SVC1 --> CACHE
    SVC1 --> DB
    SVC2 --> QUEUE
    
    style CLIENT fill:#e9ecef
    style CDN fill:#ff6b6b
    style API fill:#ffd93d
    style CACHE fill:#51cf66
    style DB fill:#339af0
```

### Componentes Essenciais

#### 1. Client Layer
- Web/Mobile apps
- CDN para assets estáticos

#### 2. Load Balancing
- Distribuição de tráfego
- Health checks
- SSL termination

#### 3. API Gateway
- Autenticação
- Rate limiting
- Request routing

#### 4. Application Services
- Microservices por domínio
- Stateless (horizontal scaling)

#### 5. Data Layer
- **Cache**: Redis (hot data)
- **Database**: PostgreSQL/MySQL (transacional)
- **Search**: Elasticsearch (full-text)
- **Queue**: Kafka/RabbitMQ (async)

---

## 🔍 Fase 4: Deep Dive (20-25 min)

### Escolha 2-3 Componentes Críticos

#### Exemplo 1: Sistema de Reservas

**Problema**: Evitar double-booking

**Solução**:
```python
# Distributed Lock com Redis
def reserve_vehicle(vehicle_id, user_id):
    lock_key = f"lock:vehicle:{vehicle_id}"
    
    # Tenta adquirir lock (15 segundos)
    if redis.set(lock_key, user_id, nx=True, ex=15):
        try:
            # Verifica disponibilidade
            vehicle = db.query("SELECT status FROM vehicles WHERE id = ?", vehicle_id)
            if vehicle.status != 'AVAILABLE':
                raise VehicleNotAvailable()
            
            # Cria reserva
            reservation = db.insert(
                "INSERT INTO reservations (vehicle_id, user_id, expires_at) VALUES (?, ?, ?)",
                vehicle_id, user_id, now() + timedelta(minutes=15)
            )
            
            # Atualiza status
            db.update("UPDATE vehicles SET status = 'RESERVED' WHERE id = ?", vehicle_id)
            
            # Publica evento
            kafka.publish('vehicle.reserved', {
                'vehicle_id': vehicle_id,
                'user_id': user_id,
                'reservation_id': reservation.id
            })
            
            return reservation
        finally:
            # Libera lock
            redis.delete(lock_key)
    else:
        raise VehicleAlreadyLocked()
```

**Trade-offs**:
- ✅ Garante atomicidade
- ✅ Simples de implementar
- ❌ Lock pode falhar (Redis down)
- ❌ Timeout pode ser curto demais

---

#### Exemplo 2: Search Service

**Problema**: Busca rápida com filtros complexos

**Arquitetura**:
```mermaid
graph LR
    USER[User Query]
    API[API Gateway]
    CACHE[Redis Cache]
    ES[Elasticsearch]
    DB[PostgreSQL]
    
    USER --> API
    API --> CACHE
    CACHE -.cache miss.-> ES
    ES -.sync.-> DB
    
    style CACHE fill:#51cf66
    style ES fill:#ffd93d
    style DB fill:#339af0
```

**Implementação**:
```javascript
async function searchVehicles(query) {
  const cacheKey = `search:${JSON.stringify(query)}`;
  
  // 1. Tenta cache
  let results = await redis.get(cacheKey);
  if (results) {
    return JSON.parse(results);
  }
  
  // 2. Busca no Elasticsearch
  results = await elasticsearch.search({
    index: 'vehicles',
    body: {
      query: {
        bool: {
          must: [
            { match: { make: query.make } },
            { range: { price: { lte: query.maxPrice } } }
          ],
          filter: {
            geo_distance: {
              distance: '50km',
              location: query.userLocation
            }
          }
        }
      },
      sort: [
        { _score: 'desc' },
        { price: 'asc' }
      ],
      size: 20
    }
  });
  
  // 3. Cache resultado (5 min)
  await redis.setex(cacheKey, 300, JSON.stringify(results));
  
  return results;
}
```

**Sincronização PostgreSQL → Elasticsearch**:
```javascript
// Consumer de eventos Kafka
kafka.subscribe('vehicle.*', async (event) => {
  switch(event.type) {
    case 'vehicle.created':
    case 'vehicle.updated':
      await elasticsearch.index({
        index: 'vehicles',
        id: event.vehicle_id,
        body: event.data
      });
      break;
      
    case 'vehicle.deleted':
      await elasticsearch.delete({
        index: 'vehicles',
        id: event.vehicle_id
      });
      break;
  }
});
```

---

#### Exemplo 3: Rate Limiting

**Problema**: Proteger API de abuso

**Algoritmo**: Token Bucket

```python
class RateLimiter:
    def __init__(self, redis, rate=100, per=60):
        self.redis = redis
        self.rate = rate  # 100 requests
        self.per = per    # por 60 segundos
    
    def is_allowed(self, user_id):
        key = f"rate_limit:{user_id}"
        now = time.time()
        
        # Remove tokens expirados
        self.redis.zremrangebyscore(key, 0, now - self.per)
        
        # Conta tokens atuais
        current = self.redis.zcard(key)
        
        if current < self.rate:
            # Adiciona novo token
            self.redis.zadd(key, {str(uuid.uuid4()): now})
            self.redis.expire(key, self.per)
            return True
        else:
            return False
```

---

## ⚖️ Fase 5: Trade-offs (8-10 min)

### Decisões Arquiteturais

#### 1. SQL vs NoSQL

| Critério | SQL (PostgreSQL) | NoSQL (MongoDB) |
|----------|------------------|-----------------|
| **Transações** | ✅ ACID completo | ❌ Limitado |
| **Joins** | ✅ Eficiente | ❌ Aplicação |
| **Escala** | ⚠️ Vertical primeiro | ✅ Horizontal fácil |
| **Schema** | ⚠️ Rígido | ✅ Flexível |
| **Quando usar** | Transações críticas | Dados não-relacionais |

**Decisão para Kavak**: PostgreSQL
- Transações financeiras (ACID necessário)
- Relacionamentos complexos (veículo ↔ reserva ↔ pagamento)
- Schema bem definido

---

#### 2. Sync vs Async

| Padrão | Sync (REST) | Async (Events) |
|--------|-------------|----------------|
| **Latência** | ✅ Baixa | ⚠️ Eventual |
| **Acoplamento** | ❌ Alto | ✅ Baixo |
| **Debugging** | ✅ Simples | ❌ Complexo |
| **Escalabilidade** | ⚠️ Limitada | ✅ Alta |
| **Quando usar** | Queries críticas | Notificações, analytics |

**Decisão para Kavak**: Híbrido
- **Sync**: Busca de veículos, criação de reserva
- **Async**: Notificações, analytics, relatórios

---

#### 3. Cache Strategy

**Cache-Aside** (Lazy Loading)
```python
def get_vehicle(id):
    # 1. Tenta cache
    vehicle = cache.get(f"vehicle:{id}")
    if vehicle:
        return vehicle
    
    # 2. Busca DB
    vehicle = db.query("SELECT * FROM vehicles WHERE id = ?", id)
    
    # 3. Popula cache
    cache.set(f"vehicle:{id}", vehicle, ttl=300)
    return vehicle
```

**Write-Through**
```python
def update_vehicle(id, data):
    # 1. Atualiza DB
    db.update("UPDATE vehicles SET ... WHERE id = ?", data, id)
    
    # 2. Atualiza cache
    cache.set(f"vehicle:{id}", data, ttl=300)
```

**Decisão**: Cache-Aside para leituras, invalidação para escritas

---

### Otimizações

#### 1. Database Indexing
```sql
-- Índices críticos
CREATE INDEX idx_vehicles_status ON vehicles(status);
CREATE INDEX idx_vehicles_price ON vehicles(price);
CREATE INDEX idx_vehicles_location ON vehicles USING GIST(location);
CREATE INDEX idx_reservations_expires ON reservations(expires_at) WHERE status = 'ACTIVE';
```

#### 2. Connection Pooling
```python
# Pool de conexões (evita overhead de criar conexão)
db_pool = ConnectionPool(
    min_size=10,
    max_size=100,
    timeout=30
)
```

#### 3. Pagination
```javascript
// Cursor-based (melhor que offset)
GET /vehicles?cursor=abc123&limit=20

// Implementação
const vehicles = await db.query(`
  SELECT * FROM vehicles
  WHERE id > ?
  ORDER BY id
  LIMIT ?
`, [cursor, limit]);
```

---

## 🎯 Checklist Final

### Antes de Finalizar, Mencione:

- [ ] **Monitoramento**: Prometheus + Grafana
- [ ] **Logging**: Centralizado (ELK Stack)
- [ ] **Alerting**: PagerDuty para incidentes
- [ ] **Backup**: Snapshots diários + PITR
- [ ] **Security**: 
  - [ ] HTTPS everywhere
  - [ ] JWT para autenticação
  - [ ] Rate limiting
  - [ ] Input validation
  - [ ] SQL injection prevention
- [ ] **Disaster Recovery**: Multi-região com failover
- [ ] **CI/CD**: Deploy automatizado com rollback
- [ ] **Testing**: Unit + Integration + Load tests

---

## 💡 Dicas de Apresentação

### ✅ DO (Faça)
- Pense em voz alta
- Pergunte antes de assumir
- Desenhe diagramas limpos
- Discuta trade-offs explicitamente
- Admita quando não sabe algo
- Foque no que importa (não se perca em detalhes)

### ❌ DON'T (Não Faça)
- Começar a desenhar sem entender requisitos
- Usar buzzwords sem explicar
- Ignorar perguntas do entrevistador
- Criar arquitetura over-engineered
- Esquecer de mencionar monitoramento
- Ficar em silêncio por muito tempo

---

## 📝 Template de Resposta Completa

### Problema Exemplo: "Design um sistema de busca de veículos"

#### 1. Requisitos (5 min)
```
Funcional:
- Busca por marca, modelo, ano, preço, localização
- Filtros múltiplos combinados
- Ordenação por relevância/preço
- Paginação

Não-Funcional:
- 1M DAU, 10M buscas/dia → ~120 req/s (pico 360 req/s)
- Latência p99 < 200ms
- Disponibilidade 99.9%
- Eventual consistency aceitável
```

#### 2. Estimativas (2 min)
```
Storage:
- 100k veículos × 10KB = 1GB
- Fotos: 100k × 5 fotos × 500KB = 250GB
- Total: ~300GB

Bandwidth:
- 360 req/s × 50KB response = 18MB/s = 144 Mbps
```

#### 3. High-Level (10 min)
```mermaid
graph TB
    CLIENT[Mobile/Web]
    CDN[CloudFlare CDN]
    LB[Load Balancer]
    API[API Gateway]
    SEARCH[Search Service]
    INV[Inventory Service]
    CACHE[Redis]
    ES[Elasticsearch]
    DB[PostgreSQL]
    KAFKA[Kafka]
    
    CLIENT --> CDN
    CDN --> LB
    LB --> API
    API --> SEARCH
    API --> INV
    
    SEARCH --> CACHE
    CACHE -.miss.-> ES
    
    INV --> DB
    INV --> KAFKA
    KAFKA --> ES
    
    style CDN fill:#ff6b6b
    style CACHE fill:#51cf66
    style ES fill:#ffd93d
    style DB fill:#339af0
```

#### 4. Deep Dive (20 min)
- Elasticsearch schema e queries
- Cache strategy (Cache-Aside)
- Sincronização PostgreSQL → Elasticsearch via Kafka
- Rate limiting com Token Bucket

#### 5. Trade-offs (8 min)
- Elasticsearch vs Algolia (controle vs facilidade)
- Sync vs Async indexing (consistência vs performance)
- Cache TTL (5 min vs 1 hora)

---

## 🎓 Recursos para Praticar

### Sites
- [Excalidraw](https://excalidraw.com/) - Desenhar diagramas
- [System Design Primer](https://github.com/donnemartin/system-design-primer)
- [ByteByteGo](https://bytebytego.com/)

### Livros
- "Designing Data-Intensive Applications" - Martin Kleppmann
- "System Design Interview" - Alex Xu

### Practice Problems
1. Design YouTube
2. Design Instagram
3. Design Uber
4. Design WhatsApp
5. Design Netflix
6. Design Twitter
7. Design TinyURL
8. Design E-commerce (Kavak!)

---

## ✨ Boa Sorte!

**Lembre-se**: A entrevista é uma **conversa colaborativa**, não um teste de conhecimento decorado. Mostre como você **pensa**, não apenas o que você **sabe**!

**Mantra**: "Clarify → Estimate → Design → Dive Deep → Optimize"
