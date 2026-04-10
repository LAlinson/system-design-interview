# Fluxo de Comunicação: Reservation ↔ Inventory

## 🔄 Diagrama de Sequência Completo

### Cenário: Usuário reserva um veículo

```
┌─────────┐   ┌────────────┐   ┌─────────────┐   ┌──────────────┐   ┌───────┐
│ Cliente │   │API Gateway │   │ Reservation │   │  Inventory   │   │ Redis │
│         │   │            │   │   Service   │   │   Service    │   │       │
└────┬────┘   └─────┬──────┘   └──────┬──────┘   └──────┬───────┘   └───┬───┘
     │              │                  │                 │               │
     │ POST /reserve│                  │                 │               │
     │ {vehicle_id: │                  │                 │               │
     │  "abc-123"}  │                  │                 │               │
     ├─────────────►│                  │                 │               │
     │              │                  │                 │               │
     │              │ 1. Valida auth   │                 │               │
     │              │    (JWT)         │                 │               │
     │              │                  │                 │               │
     │              │ 2. Roteia request│                 │               │
     │              ├─────────────────►│                 │               │
     │              │                  │                 │               │
     │              │                  │ 3. Adquire lock │               │
     │              │                  │ SETNX lock:abc  │               │
     │              │                  ├────────────────────────────────►│
     │              │                  │                 │               │
     │              │                  │ OK (lock adquirido)             │
     │              │                  │◄────────────────────────────────┤
     │              │                  │                 │               │
     │              │                  │ 4. Verifica disponibilidade     │
     │              │                  │ GET /vehicles/abc-123/status    │
     │              │                  ├────────────────►│               │
     │              │                  │                 │               │
     │              │                  │ {status: "available",           │
     │              │                  │  price: 75000}  │               │
     │              │                  │◄────────────────┤               │
     │              │                  │                 │               │
     │              │                  │ 5. Cria reserva │               │
     │              │                  │ INSERT INTO     │               │
     │              │                  │ reservations    │               │
     │              │                  │ (PENDING)       │               │
     │              │                  │                 │               │
     │              │                  │ 6. Atualiza status do veículo   │
     │              │                  │ PATCH /vehicles/abc-123         │
     │              │                  │ {status: "reserved",            │
     │              │                  │  reserved_by: "user-456",       │
     │              │                  │  reserved_until: "2026-02-09T17:00"}
     │              │                  ├────────────────►│               │
     │              │                  │                 │               │
     │              │                  │                 │ UPDATE vehicles│
     │              │                  │                 │ SET status=   │
     │              │                  │                 │ 'reserved'    │
     │              │                  │                 │               │
     │              │                  │ 200 OK          │               │
     │              │                  │◄────────────────┤               │
     │              │                  │                 │               │
     │              │                  │ 7. Confirma reserva             │
     │              │                  │ UPDATE          │               │
     │              │                  │ reservations    │               │
     │              │                  │ SET status=     │               │
     │              │                  │ 'CONFIRMED'     │               │
     │              │                  │                 │               │
     │              │                  │ 8. Libera lock  │               │
     │              │                  │ DEL lock:abc    │               │
     │              │                  ├────────────────────────────────►│
     │              │                  │                 │               │
     │              │ {reservation_id, │                 │               │
     │              │  vehicle_id,     │                 │               │
     │              │  expires_at}     │                 │               │
     │              │◄─────────────────┤                 │               │
     │              │                  │                 │               │
     │ 200 OK       │                  │                 │               │
     │ {success}    │                  │                 │               │
     │◄─────────────┤                  │                 │               │
```

---

## 💥 Cenário de Falha: O que acontece se algo der errado?

### Caso 1: Inventory Service está fora do ar

```
Reservation Service                 Inventory Service
       │                                   │
       │ PATCH /vehicles/abc-123           │
       ├──────────────────────────────────►│ ❌ TIMEOUT
       │                                   │
       │ ⚠️  Erro detectado                │
       │                                   │
       │ ROLLBACK:                         │
       │ - Cancela reserva (DELETE)        │
       │ - Libera lock no Redis            │
       │                                   │
       │ Retorna erro ao cliente           │
       │ "Service temporarily unavailable" │
```

### Caso 2: Veículo já foi reservado (race condition)

```
User A                  User B                  Inventory
  │                       │                        │
  │ Reserve abc-123       │                        │
  ├──────────────────────────────────────────────►│
  │                       │                        │
  │                       │ Reserve abc-123        │
  │                       ├───────────────────────►│
  │                       │                        │
  │                       │ ❌ 409 Conflict        │
  │                       │ "Already reserved"     │
  │                       │◄───────────────────────┤
  │                       │                        │
  │ ✅ 200 OK             │                        │
  │◄──────────────────────────────────────────────┤
```

---

## 🔐 Implementação com Distributed Lock (Redis)

### Por que precisamos de lock?

**Problema sem lock:**
```
Tempo    Reservation A              Reservation B
T0       Verifica: disponível       -
T1       -                          Verifica: disponível
T2       Reserva!                   -
T3       -                          Reserva! ❌ DOUBLE BOOKING!
```

**Solução com lock:**
```
Tempo    Reservation A              Reservation B
T0       Adquire lock ✅            -
T1       Verifica: disponível       Tenta lock ❌ (bloqueado)
T2       Reserva!                   Aguarda...
T3       Libera lock                -
T4       -                          Adquire lock ✅
T5       -                          Verifica: reservado
T6       -                          Retorna erro ✅
```

### Código de Exemplo

```javascript
// Reservation Service
class ReservationService {
  async createReservation(vehicleId, userId) {
    const lockKey = `lock:vehicle:${vehicleId}`;
    const lockValue = uuid(); // Identificador único
    const lockTTL = 10; // 10 segundos
    
    try {
      // 1. Adquire lock (SETNX = SET if Not eXists)
      const lockAcquired = await redis.set(
        lockKey, 
        lockValue, 
        'NX',  // Only set if not exists
        'EX',  // Set expiry
        lockTTL
      );
      
      if (!lockAcquired) {
        throw new Error('Vehicle is being reserved by another user');
      }
      
      // 2. Verifica disponibilidade no Inventory
      const vehicle = await inventoryClient.getVehicle(vehicleId);
      
      if (vehicle.status !== 'available') {
        throw new Error('Vehicle is not available');
      }
      
      // 3. Cria reserva (status: PENDING)
      const reservation = await db.reservations.create({
        id: uuid(),
        vehicle_id: vehicleId,
        user_id: userId,
        status: 'PENDING',
        price: vehicle.price,
        expires_at: new Date(Date.now() + 15 * 60 * 1000) // 15 min
      });
      
      // 4. Atualiza status no Inventory
      await inventoryClient.updateVehicleStatus(vehicleId, {
        status: 'reserved',
        reserved_by: userId,
        reserved_until: reservation.expires_at,
        reservation_id: reservation.id
      });
      
      // 5. Confirma reserva
      await db.reservations.update(reservation.id, {
        status: 'CONFIRMED'
      });
      
      return reservation;
      
    } catch (error) {
      // ROLLBACK em caso de erro
      if (reservation?.id) {
        await db.reservations.delete(reservation.id);
      }
      throw error;
      
    } finally {
      // 6. SEMPRE libera o lock (mesmo em caso de erro)
      // Verifica se o lock ainda é nosso antes de deletar
      const currentLock = await redis.get(lockKey);
      if (currentLock === lockValue) {
        await redis.del(lockKey);
      }
    }
  }
}
```

```javascript
// Inventory Service
class InventoryService {
  async updateVehicleStatus(vehicleId, updateData) {
    // Usa transação do banco para garantir consistência
    return await db.transaction(async (trx) => {
      // Lock pessimista no banco (FOR UPDATE)
      const vehicle = await trx('vehicles')
        .where({ id: vehicleId })
        .forUpdate()  // Bloqueia a linha até commit
        .first();
      
      if (!vehicle) {
        throw new Error('Vehicle not found');
      }
      
      // Valida transição de status
      if (vehicle.status === 'reserved' && updateData.status === 'reserved') {
        throw new Error('Vehicle already reserved');
      }
      
      // Atualiza
      await trx('vehicles')
        .where({ id: vehicleId })
        .update({
          status: updateData.status,
          reserved_by: updateData.reserved_by,
          reserved_until: updateData.reserved_until,
          updated_at: new Date()
        });
      
      // Publica evento para outros serviços
      await eventBus.publish('vehicle.status.changed', {
        vehicle_id: vehicleId,
        old_status: vehicle.status,
        new_status: updateData.status,
        timestamp: Date.now()
      });
      
      return { success: true };
    });
  }
}
```

---

## 🎯 Pontos Importantes para a Entrevista

### 1. **Dois níveis de proteção**
- **Redis Lock**: Previne race conditions entre instâncias do Reservation Service
- **Database Lock (FOR UPDATE)**: Previne race conditions no Inventory Service

### 2. **Idempotência**
```javascript
// Se a mesma requisição chegar 2x, não cria reserva duplicada
const existingReservation = await db.reservations.findOne({
  vehicle_id: vehicleId,
  user_id: userId,
  status: ['PENDING', 'CONFIRMED']
});

if (existingReservation) {
  return existingReservation; // Retorna a existente
}
```

### 3. **Timeout e Expiração**
- Lock no Redis expira em 10s (evita deadlock se serviço cair)
- Reserva expira em 15 minutos (libera veículo automaticamente)

### 4. **Observabilidade**
```javascript
// Log estruturado para rastreamento
logger.info('reservation.created', {
  reservation_id: reservation.id,
  vehicle_id: vehicleId,
  user_id: userId,
  duration_ms: Date.now() - startTime,
  trace_id: request.traceId
});
```

---

## 📊 Resposta para a Entrevista

> "Sim, exatamente! O Inventory Service expõe uma API REST que o Reservation Service chama.
> 
> **Fluxo:**
> 1. Reservation adquire um distributed lock no Redis (evita race conditions)
> 2. Chama `GET /vehicles/{id}` para verificar disponibilidade
> 3. Se disponível, cria reserva com status PENDING
> 4. Chama `PATCH /vehicles/{id}` para marcar como 'reserved'
> 5. Se sucesso, confirma reserva; se falha, faz rollback
> 6. Libera o lock
> 
> **Proteções:**
> - Redis lock para coordenação entre instâncias
> - Database lock (FOR UPDATE) para consistência
> - Timeout de 10s no lock (evita deadlock)
> - Reserva expira em 15 min (libera automaticamente)
> 
> **Trade-off:** Comunicação síncrona é mais simples, mas cria acoplamento. Para operações críticas como reserva, prefiro garantir consistência imediata."

---

## 🔄 Alternativa: Event-Driven (Assíncrono)

Se a entrevistadora perguntar sobre alternativas:

```
Reservation Service                 Event Bus                 Inventory Service
       │                               │                            │
       │ 1. Cria reserva (PENDING)     │                            │
       │                               │                            │
       │ 2. Publica evento             │                            │
       │ "ReservationRequested"        │                            │
       ├──────────────────────────────►│                            │
       │                               │                            │
       │ 3. Retorna ao cliente         │                            │
       │ {status: "pending"}           │                            │
       │                               │                            │
       │                               │ 4. Consome evento          │
       │                               ├───────────────────────────►│
       │                               │                            │
       │                               │ 5. Atualiza status         │
       │                               │                            │
       │                               │ 6. Publica resultado       │
       │                               │ "VehicleReserved"          │
       │                               │◄───────────────────────────┤
       │                               │                            │
       │ 7. Consome resultado          │                            │
       │◄──────────────────────────────┤                            │
       │                               │                            │
       │ 8. Notifica cliente           │                            │
       │ (WebSocket/Push)              │                            │
```

**Quando usar:**
- ✅ Alta escala (milhões de reservas/dia)
- ✅ Desacoplamento é prioridade
- ✅ Eventual consistency é aceitável

**Trade-off:**
- ❌ Mais complexo
- ❌ Usuário não tem confirmação imediata
- ❌ Precisa de WebSocket para notificar cliente
