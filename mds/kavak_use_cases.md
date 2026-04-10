# Casos de Uso Detalhados - Sistema Kavak

## 📋 Índice de Casos de Uso

1. [Busca de Veículos](#1-busca-de-veículos)
2. [Reserva de Veículo](#2-reserva-de-veículo)
3. [Processamento de Pagamento](#3-processamento-de-pagamento)
4. [Agendamento de Inspeção](#4-agendamento-de-inspeção)
5. [Atualização de Inventário](#5-atualização-de-inventário)
6. [Geração de Relatórios](#6-geração-de-relatórios)
7. [Processamento de Imagens](#7-processamento-de-imagens)
8. [Tratamento de Falhas](#8-tratamento-de-falhas)

---

## 1. Busca de Veículos

### 🎯 Objetivo
Usuário busca veículos disponíveis com filtros (marca, modelo, preço, localização).

### 🔄 Fluxo Detalhado

```mermaid
sequenceDiagram
    participant U as 👤 Usuário
    participant M as 📱 App
    participant CDN as ☁️ CDN
    participant GW as 🚪 Gateway
    participant RC as 💾 Redis
    participant SQ as 🔍 Search Query
    participant ES as 🔎 Elasticsearch
    
    U->>M: Busca "Toyota Corolla < R$80k"
    M->>CDN: GET /api/search?make=Toyota&model=Corolla&maxPrice=80000
    
    alt Cache Hit CDN
        CDN-->>M: 200 OK (cached results)
    else Cache Miss
        CDN->>GW: Forward request
        GW->>RC: GET search:toyota:corolla:80000
        
        alt Cache Hit Redis
            RC-->>GW: Cached results (TTL: 5min)
            GW-->>CDN: 200 OK + Cache-Control
            CDN-->>M: 200 OK
        else Cache Miss Redis
            GW->>SQ: searchVehicles(filters)
            SQ->>ES: Query DSL
            Note over ES: Full-text search<br/>+ Geo-distance filter<br/>+ Price range
            ES-->>SQ: 25 vehicles found
            SQ->>RC: SET cache (TTL: 5min)
            SQ-->>GW: 200 OK
            GW-->>CDN: 200 OK + Cache-Control
            CDN-->>M: 200 OK
        end
    end
    
    M-->>U: Exibe lista de veículos
```

### 💬 Comunicação entre Componentes

| Origem | Destino | Protocolo | Payload | Propósito |
|--------|---------|-----------|---------|-----------|
| App | CDN | HTTPS | Query params | Busca inicial |
| CDN | Gateway | HTTPS | Query params | Cache miss |
| Gateway | Redis | Redis Protocol | Cache key | Verificar cache |
| Gateway | Search Query | gRPC | `SearchRequest` | Executar busca |
| Search Query | Elasticsearch | HTTP/JSON | Query DSL | Buscar documentos |
| Search Query | Redis | Redis Protocol | JSON result | Cachear resultado |

### 📊 Query Elasticsearch (Exemplo)

```json
{
  "query": {
    "bool": {
      "must": [
        { "match": { "make": "Toyota" } },
        { "match": { "model": "Corolla" } }
      ],
      "filter": [
        { "range": { "price": { "lte": 80000 } } },
        { "term": { "status": "AVAILABLE" } },
        {
          "geo_distance": {
            "distance": "50km",
            "location": { "lat": -23.55, "lon": -46.63 }
          }
        }
      ]
    }
  },
  "sort": [
    { "price": "asc" },
    { "_score": "desc" }
  ],
  "size": 25
}
```

---

## 2. Reserva de Veículo

### 🎯 Objetivo
Usuário reserva um veículo por 15 minutos para completar a compra.

### 🔄 Fluxo Detalhado

```mermaid
sequenceDiagram
    participant U as 👤 Usuário
    participant M as 📱 App
    participant GW as 🚪 Gateway
    participant A as 🔐 Auth
    participant RC as Command
    participant DB as 🗄️ Res DB
    participant K as 📨 Kafka
    participant I as 📦 Inventory
    participant S as 🔍 Search
    participant N as 🔔 Notif
    
    U->>M: Clica "Reservar"
    M->>GW: POST /reservations<br/>{vehicleId, userId}
    GW->>A: Validate JWT
    A-->>GW: ✅ Valid
    
    GW->>RC: createReservation(data)
    
    Note over RC: Validações
    RC->>RC: Check user limits
    RC->>RC: Validate vehicle availability
    
    RC->>DB: BEGIN TRANSACTION
    RC->>DB: INSERT reservation
    RC->>DB: COMMIT
    DB-->>RC: Reservation ID
    
    Note over RC,K: Publica Evento
    RC->>K: PUBLISH 'vehicle.reserved'<br/>{vehicleId, userId, expiresAt}
    K-->>RC: ACK
    
    RC-->>GW: 201 Created
    GW-->>M: 201 Created
    M-->>U: ✅ Reservado!
    
    par Consumers Paralelos
        K->>I: vehicle.reserved
        I->>I: UPDATE status='RESERVED'
        I->>K: PUBLISH 'inventory.updated'
    and
        K->>S: vehicle.reserved
        S->>S: UPDATE search index
    and
        K->>N: vehicle.reserved
        N->>N: Send email/SMS
    end
```

### 💬 Comunicação entre Componentes

| Origem | Destino | Protocolo | Mensagem | Dados |
|--------|---------|-----------|----------|-------|
| App | Gateway | HTTPS POST | `/reservations` | `{vehicleId, userId}` |
| Gateway | Auth | gRPC | `ValidateToken` | JWT token |
| Gateway | Reservation Cmd | gRPC | `CreateReservation` | Reservation data |
| Res Cmd | Res DB | SQL | `INSERT` | Reservation record |
| Res Cmd | Kafka | Kafka Protocol | `vehicle.reserved` | Event payload |
| Kafka | Inventory | Kafka Protocol | Event | Consumer group |
| Kafka | Search | Kafka Protocol | Event | Consumer group |
| Kafka | Notification | Kafka Protocol | Event | Consumer group |

### 📨 Evento Kafka (Exemplo)

```json
{
  "topic": "vehicle.reserved",
  "key": "vehicle-abc-123",
  "value": {
    "eventId": "evt-789",
    "eventType": "VehicleReserved",
    "timestamp": "2026-02-14T19:30:00Z",
    "version": "1.0",
    "data": {
      "vehicleId": "abc-123",
      "userId": "user-456",
      "reservationId": "res-789",
      "expiresAt": "2026-02-14T19:45:00Z",
      "metadata": {
        "source": "reservation-service",
        "correlationId": "req-xyz"
      }
    }
  }
}
```

---

## 3. Processamento de Pagamento

### 🎯 Objetivo
Processar pagamento e finalizar venda do veículo.

### 🔄 Fluxo Detalhado (Saga Pattern)

```mermaid
sequenceDiagram
    participant U as 👤 Usuário
    participant P as 💳 Payment Cmd
    participant PDB as 🗄️ Pay DB
    participant K as 📨 Kafka
    participant I as 📦 Inventory
    participant R as 🎫 Reservation
    participant EXT as 🏦 Gateway Externo
    
    U->>P: POST /payments<br/>{reservationId, cardToken}
    
    Note over P: SAGA STEP 1: Validate
    P->>P: Validate reservation
    P->>P: Validate payment method
    
    Note over P: SAGA STEP 2: Process Payment
    P->>EXT: Charge card
    EXT-->>P: ✅ Payment approved
    
    P->>PDB: INSERT payment (status=APPROVED)
    P->>K: PUBLISH 'payment.completed'
    
    Note over K: SAGA STEP 3: Update Inventory
    K->>I: payment.completed
    I->>I: UPDATE status='SOLD'
    I->>K: PUBLISH 'vehicle.sold'
    
    Note over K: SAGA STEP 4: Close Reservation
    K->>R: vehicle.sold
    R->>R: UPDATE status='COMPLETED'
    
    alt Falha no Pagamento
        EXT-->>P: ❌ Payment declined
        P->>K: PUBLISH 'payment.failed'
        K->>R: payment.failed
        R->>R: COMPENSATE: Release reservation
        R->>K: PUBLISH 'reservation.cancelled'
        K->>I: reservation.cancelled
        I->>I: COMPENSATE: status='AVAILABLE'
    end
```

### 💬 Saga Pattern - Compensações

| Evento | Ação | Compensação (se falhar) |
|--------|------|-------------------------|
| `payment.initiated` | Charge card | Refund |
| `payment.completed` | Update inventory → SOLD | Revert → AVAILABLE |
| `vehicle.sold` | Close reservation | Reopen reservation |
| `payment.failed` | Release reservation | N/A |

---

## 4. Agendamento de Inspeção

### 🎯 Objetivo
Agendar inspeção técnica do veículo com processamento assíncrono.

### 🔄 Fluxo Detalhado

```mermaid
sequenceDiagram
    participant U as 👤 Usuário
    participant I as 🔧 Inspection Cmd
    participant Q as 📬 Queue
    participant W as 👷 Worker
    participant DLQ as ⚠️ DLQ
    participant N as 🔔 Notif
    participant CAL as 📅 Calendar API
    
    U->>I: POST /inspections<br/>{vehicleId, date, time}
    I->>Q: Enqueue task
    I-->>U: 202 Accepted<br/>{taskId}
    
    Note over Q,W: Processamento Assíncrono
    Q->>W: Dequeue task
    
    W->>CAL: Check inspector availability
    CAL-->>W: ✅ Available
    
    W->>CAL: Create calendar event
    CAL-->>W: Event created
    
    W->>N: Send confirmation
    N->>N: Email + SMS
    
    W-->>Q: ACK (success)
    
    alt Falha no Worker
        W->>CAL: Check availability
        CAL-->>W: ❌ API Error
        
        Note over W: Retry Logic
        W->>W: Retry count < 3?
        
        alt Retry
            W->>Q: Requeue with delay
            Note over Q: Exponential backoff<br/>1s → 2s → 4s
        else Max retries
            W->>DLQ: Move to DLQ
            W->>N: Alert admin
        end
    end
```

### 💬 Dead Letter Queue - Tratamento

| Tentativa | Delay | Ação |
|-----------|-------|------|
| 1 | 0s | Processamento imediato |
| 2 | 1s | Retry após 1 segundo |
| 3 | 2s | Retry após 2 segundos |
| 4 | 4s | Retry após 4 segundos |
| Falha | - | Move para DLQ + Alerta |

---

## 5. Atualização de Inventário

### 🎯 Objetivo
Adicionar novo veículo ao inventário e propagar para todos os sistemas.

### 🔄 Fluxo Detalhado

```mermaid
sequenceDiagram
    participant A as 👨‍💼 Admin
    participant I as 📦 Inventory Cmd
    participant DB as 🗄️ Inv DB
    participant K as 📨 Kafka
    participant S as 🔍 Search
    participant ES as 🔎 Elasticsearch
    participant IMG as 🖼️ Image Processor
    participant S3 as ☁️ S3
    participant RC as 💾 Redis
    
    A->>I: POST /vehicles<br/>{make, model, year, images[]}
    
    Note over I: Validações
    I->>I: Validate VIN
    I->>I: Validate pricing
    
    I->>DB: INSERT vehicle
    DB-->>I: Vehicle ID
    
    I->>K: PUBLISH 'vehicle.created'
    I-->>A: 201 Created
    
    par Processamento Paralelo
        Note over K,S: Consumer 1: Search
        K->>S: vehicle.created
        S->>ES: Index document
        ES-->>S: Indexed
        
    and
        Note over K,IMG: Consumer 2: Images
        K->>IMG: vehicle.created
        loop Para cada imagem
            IMG->>IMG: Resize (thumbnail)
            IMG->>IMG: Optimize (compress)
            IMG->>IMG: Watermark
            IMG->>S3: Upload processed
        end
        IMG->>K: PUBLISH 'images.processed'
        
    and
        Note over K,RC: Consumer 3: Cache
        K->>RC: vehicle.created
        RC->>RC: Warm cache
        RC->>RC: SET vehicle:{id}
    end
```

### 💬 Processamento de Imagens

| Etapa | Ação | Ferramenta | Output |
|-------|------|------------|--------|
| 1 | Download original | HTTP | `original.jpg` (5MB) |
| 2 | Resize thumbnail | Sharp/ImageMagick | `thumb_200x150.jpg` (50KB) |
| 3 | Resize medium | Sharp/ImageMagick | `medium_800x600.jpg` (200KB) |
| 4 | Optimize | Mozjpeg | Reduz 30% tamanho |
| 5 | Watermark | ImageMagick | Logo Kavak |
| 6 | Upload S3 | AWS SDK | 3 versões |

---

## 6. Geração de Relatórios

### 🎯 Objetivo
Gerar relatório mensal de vendas (operação pesada).

### 🔄 Fluxo Detalhado

```mermaid
sequenceDiagram
    participant A as 👨‍💼 Admin
    participant R as 📄 Report API
    participant Q as 📬 Queue
    participant W as 👷 Worker
    participant AN as 📊 Analytics DB
    participant S3 as ☁️ S3
    participant N as 🔔 Notif
    
    A->>R: POST /reports/monthly<br/>{month, year}
    R->>Q: Enqueue job
    R-->>A: 202 Accepted<br/>{jobId, statusUrl}
    
    A->>R: GET /reports/jobs/{jobId}
    R-->>A: {status: "PENDING"}
    
    Note over Q,W: Background Processing
    Q->>W: Dequeue job
    W->>W: Update status: PROCESSING
    
    W->>AN: Query sales data
    AN-->>W: 10,000 records
    
    W->>W: Aggregate metrics
    W->>W: Generate charts
    W->>W: Create PDF
    
    W->>S3: Upload report.pdf
    S3-->>W: URL
    
    W->>W: Update status: COMPLETED
    W->>N: Send email with link
    
    A->>R: GET /reports/jobs/{jobId}
    R-->>A: {status: "COMPLETED", url: "..."}
```

### 💬 Status do Job

| Status | Descrição | Ação do Usuário |
|--------|-----------|-----------------|
| `PENDING` | Na fila | Aguardar |
| `PROCESSING` | Executando | Aguardar |
| `COMPLETED` | Finalizado | Download |
| `FAILED` | Erro | Retry ou suporte |

---

## 7. Processamento de Imagens

### 🎯 Objetivo
Upload e processamento de múltiplas imagens de veículos.

### 🔄 Fluxo Detalhado

```mermaid
sequenceDiagram
    participant U as 👤 Usuário
    participant A as 📱 App
    participant GW as 🚪 Gateway
    participant UP as 📤 Upload Service
    participant S3 as ☁️ S3
    participant K as 📨 Kafka
    participant IMG as 🖼️ Image Worker
    participant CDN as ☁️ CDN
    
    U->>A: Seleciona 10 fotos
    A->>GW: POST /upload/presigned-url
    GW->>UP: Generate presigned URLs
    UP->>S3: Create presigned URLs (10x)
    S3-->>UP: URLs (valid 15min)
    UP-->>A: 10 upload URLs
    
    loop Para cada imagem
        A->>S3: PUT image (direct upload)
        S3-->>A: ✅ Uploaded
    end
    
    A->>GW: POST /vehicles/{id}/images<br/>{s3Keys[]}
    GW->>UP: Process images
    UP->>K: PUBLISH 'images.uploaded'
    UP-->>A: 202 Accepted
    
    K->>IMG: images.uploaded
    
    par Processamento Paralelo
        IMG->>S3: Download original-1
        IMG->>IMG: Process
        IMG->>S3: Upload variants
        IMG->>CDN: Invalidate cache
    and
        IMG->>S3: Download original-2
        IMG->>IMG: Process
        IMG->>S3: Upload variants
        IMG->>CDN: Invalidate cache
    end
    
    IMG->>K: PUBLISH 'images.processed'
```

### 💬 Variantes de Imagem

| Variante | Dimensões | Uso | Tamanho |
|----------|-----------|-----|---------|
| `thumbnail` | 200x150 | Lista de veículos | ~50KB |
| `medium` | 800x600 | Detalhes mobile | ~200KB |
| `large` | 1920x1440 | Detalhes desktop | ~500KB |
| `original` | Original | Backup/zoom | ~5MB |

---

## 8. Tratamento de Falhas

### 🎯 Objetivo
Demonstrar resiliência do sistema com Circuit Breaker e Retry.

### 🔄 Fluxo com Service Mesh

```mermaid
sequenceDiagram
    participant A as Service A
    participant P1 as Envoy Proxy A
    participant P2 as Envoy Proxy B
    participant B as Service B
    participant CB as Circuit Breaker
    
    Note over A,B: Cenário 1: Requisições Normais
    A->>P1: Request
    P1->>P2: mTLS encrypted
    P2->>B: Request
    B-->>P2: 200 OK
    P2-->>P1: Response
    P1-->>A: 200 OK
    
    Note over A,B: Cenário 2: Service B Lento
    A->>P1: Request
    P1->>P2: Request
    P2->>B: Request
    Note over B: Timeout 3s
    B-->>P2: ⏱️ Slow response
    P2->>CB: Record latency
    CB->>CB: Threshold exceeded
    P2-->>P1: 200 OK (delayed)
    
    Note over A,B: Cenário 3: Circuit Breaker OPEN
    A->>P1: Request
    P1->>CB: Check circuit state
    CB-->>P1: ⚠️ OPEN (fail fast)
    P1-->>A: 503 Service Unavailable
    
    Note over CB: Wait 30s...
    
    Note over A,B: Cenário 4: Circuit HALF-OPEN
    A->>P1: Request
    P1->>CB: Check circuit state
    CB-->>P1: 🟡 HALF-OPEN (test)
    P1->>P2: Single test request
    P2->>B: Request
    B-->>P2: 200 OK ✅
    P2-->>P1: 200 OK
    CB->>CB: Success → CLOSED
    P1-->>A: 200 OK
```

### 💬 Estados do Circuit Breaker

| Estado | Comportamento | Transição |
|--------|---------------|-----------|
| **CLOSED** | Requisições normais | 5 falhas consecutivas → OPEN |
| **OPEN** | Fail fast (503) | Após 30s → HALF-OPEN |
| **HALF-OPEN** | Testa 1 requisição | Sucesso → CLOSED<br/>Falha → OPEN |

### 📊 Configuração Istio

```yaml
apiVersion: networking.istio.io/v1alpha3
kind: DestinationRule
metadata:
  name: circuit-breaker
spec:
  host: inventory-service
  trafficPolicy:
    connectionPool:
      tcp:
        maxConnections: 100
      http:
        http1MaxPendingRequests: 50
        maxRequestsPerConnection: 2
    outlierDetection:
      consecutiveErrors: 5
      interval: 30s
      baseEjectionTime: 30s
      maxEjectionPercent: 50
```

---

## 📊 Resumo de Comunicação

### Protocolos Utilizados

| Protocolo | Onde | Por quê |
|-----------|------|---------|
| **HTTPS/REST** | Cliente ↔ Gateway | Padrão web, fácil debug |
| **gRPC** | Gateway ↔ Services | Performance, type-safe |
| **Kafka** | Event Bus | Pub/sub, durabilidade |
| **Redis Protocol** | Cache operations | Alta performance |
| **SQL** | Services ↔ Databases | Transações ACID |
| **mTLS** | Service Mesh | Segurança entre serviços |

### Padrões de Integração

| Padrão | Uso | Benefício |
|--------|-----|-----------|
| **Request/Response** | Queries síncronas | Resposta imediata |
| **Publish/Subscribe** | Eventos assíncronos | Desacoplamento |
| **Queue-based** | Tarefas pesadas | Resiliência |
| **Cache-aside** | Leituras frequentes | Performance |
| **Saga** | Transações distribuídas | Consistência eventual |
| **Circuit Breaker** | Chamadas externas | Resiliência |

