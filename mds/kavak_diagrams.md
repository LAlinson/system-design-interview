# Diagramas - Sistema Kavak com Melhorias de Escalabilidade

## 🔄 Diagrama de Sequência - Fluxo de Reserva de Veículo

Este diagrama mostra o fluxo completo desde a entrada da requisição do usuário até o processamento assíncrono com arquitetura event-driven.

```mermaid
sequenceDiagram
    actor User as 👤 Usuário
    participant Mobile as 📱 Mobile App
    participant CDN as 🌐 CDN/CloudFlare
    participant GW as 🚪 API Gateway
    participant Auth as 🔐 Auth Service
    participant Redis as 💾 Redis Cache
    participant ResSvc as 🎫 Reservation Service
    participant ResDB as 🗄️ Reservation DB
    participant Kafka as 📨 Kafka Event Bus
    participant InvSvc as 📦 Inventory Service
    participant InvDB as 🗄️ Inventory DB
    participant SearchSvc as 🔍 Search Service
    participant ES as 🔎 Elasticsearch
    participant NotifSvc as 🔔 Notification Service
    participant Analytics as 📊 Analytics Service
    
    Note over User,Analytics: FASE 1: AUTENTICAÇÃO E CACHE
    User->>Mobile: Clica em "Reservar Veículo"
    Mobile->>CDN: GET /api/vehicles/abc-123
    
    alt Cache Hit no CDN
        CDN-->>Mobile: 200 OK (dados em cache)
    else Cache Miss no CDN
        CDN->>GW: Forward Request
        GW->>Auth: Valida JWT Token
        Auth-->>GW: Token válido ✅
        
        GW->>Redis: GET vehicle:abc-123
        alt Cache Hit no Redis
            Redis-->>GW: Dados do veículo
            GW-->>CDN: 200 OK
            CDN-->>Mobile: 200 OK
        else Cache Miss no Redis
            GW->>InvSvc: GET /vehicles/abc-123
            InvSvc->>InvDB: SELECT * FROM vehicles WHERE id='abc-123'
            InvDB-->>InvSvc: Vehicle data
            InvSvc->>Redis: SET vehicle:abc-123 (TTL: 15min)
            InvSvc-->>GW: 200 OK
            GW-->>CDN: 200 OK (Cache-Control: 5min)
            CDN-->>Mobile: 200 OK
        end
    end
    
    Note over User,Analytics: FASE 2: RESERVA DO VEÍCULO (COMMAND)
    User->>Mobile: Confirma reserva
    Mobile->>GW: POST /api/reservations
    GW->>Auth: Valida JWT Token
    Auth-->>GW: Token válido ✅
    
    GW->>ResSvc: POST /reservations<br/>{vehicleId, userId}
    
    Note over ResSvc: Validações de negócio
    ResSvc->>Redis: GET vehicle:abc-123
    Redis-->>ResSvc: Status: AVAILABLE ✅
    
    ResSvc->>ResDB: BEGIN TRANSACTION
    ResSvc->>ResDB: INSERT INTO reservations<br/>(vehicle_id, user_id, expires_at)
    ResDB-->>ResSvc: Reservation created
    ResSvc->>ResDB: COMMIT
    
    Note over ResSvc,Kafka: FASE 3: PUBLICAÇÃO DE EVENTO
    ResSvc->>Kafka: PUBLISH 'vehicle.reserved'<br/>{vehicleId, userId, expiresAt}
    Kafka-->>ResSvc: ACK (evento persistido)
    
    ResSvc->>Redis: DEL vehicle:abc-123<br/>(invalida cache)
    ResSvc-->>GW: 201 Created<br/>{reservationId, expiresAt}
    GW-->>Mobile: 201 Created
    Mobile-->>User: ✅ "Veículo reservado!"
    
    Note over User,Analytics: FASE 4: PROCESSAMENTO ASSÍNCRONO (EVENT-DRIVEN)
    
    par Processamento Paralelo de Eventos
        Note over Kafka,InvSvc: Consumer 1: Inventory Service
        Kafka->>InvSvc: CONSUME 'vehicle.reserved'
        InvSvc->>InvDB: UPDATE vehicles<br/>SET status='RESERVED'<br/>WHERE id='abc-123'
        InvDB-->>InvSvc: Updated ✅
        InvSvc->>Redis: DEL vehicle:abc-123
        InvSvc->>Kafka: PUBLISH 'inventory.updated'
        
    and
        Note over Kafka,SearchSvc: Consumer 2: Search Service
        Kafka->>SearchSvc: CONSUME 'vehicle.reserved'
        SearchSvc->>ES: UPDATE vehicles/_doc/abc-123<br/>{status: 'RESERVED'}
        ES-->>SearchSvc: Updated ✅
        
    and
        Note over Kafka,NotifSvc: Consumer 3: Notification Service
        Kafka->>NotifSvc: CONSUME 'vehicle.reserved'
        NotifSvc->>NotifSvc: Renderiza template email
        NotifSvc->>NotifSvc: Envia Email/SMS/Push
        Note over NotifSvc: ✉️ "Seu veículo foi reservado!"
        
    and
        Note over Kafka,Analytics: Consumer 4: Analytics Service
        Kafka->>Analytics: CONSUME 'vehicle.reserved'
        Analytics->>Analytics: Registra métrica:<br/>- reservation_created<br/>- vehicle_id<br/>- timestamp
        Note over Analytics: 📊 Dashboard atualizado
    end
    
    Note over User,Analytics: FASE 5: CONFIRMAÇÃO FINAL
    Mobile->>GW: GET /api/reservations/{id}
    GW->>ResSvc: GET /reservations/{id}
    ResSvc->>ResDB: SELECT * FROM reservations
    ResDB-->>ResSvc: Reservation data
    ResSvc-->>GW: 200 OK
    GW-->>Mobile: 200 OK
    Mobile-->>User: 📄 Detalhes da reserva
```

---

## 🏗️ Diagrama de Design do Sistema - Arquitetura Completa

Este diagrama mostra a arquitetura completa do sistema Kavak com todas as melhorias de escalabilidade propostas.

```mermaid
graph TB
    subgraph "CAMADA DE CLIENTE"
        USER[("👤 Usuário")]
        MOBILE["📱 Mobile App<br/>(iOS/Android)"]
        WEB["💻 Web App<br/>(React)"]
    end
    
    subgraph "CAMADA DE EDGE"
        DNS["🌐 Global DNS<br/>Route53<br/>GeoDNS Routing"]
        CDN["☁️ CDN Global<br/>CloudFlare<br/>Cache: 24h<br/>Hit Rate: 95%"]
    end
    
    subgraph "CAMADA DE GATEWAY"
        APIGW["🚪 API Gateway<br/>Kong/AWS API GW<br/>• Rate Limiting<br/>• Auth<br/>• Routing"]
        GRAPHQL["🔷 GraphQL Gateway<br/>Apollo Federation<br/>• Query Planning<br/>• Schema Stitching"]
    end
    
    subgraph "CAMADA DE AUTENTICAÇÃO"
        AUTH["🔐 Auth Service<br/>• JWT Tokens<br/>• OAuth2<br/>• Session Mgmt"]
        AUTHDB[("🗄️ Auth DB<br/>PostgreSQL")]
    end
    
    subgraph "CAMADA DE SERVIÇOS - WRITE SIDE"
        INV_CMD["📝 Inventory<br/>Command Handler"]
        RES_CMD["📝 Reservation<br/>Command Handler"]
        PAY_CMD["📝 Payment<br/>Command Handler"]
        INSP_CMD["📝 Inspection<br/>Command Handler"]
    end
    
    subgraph "CAMADA DE SERVIÇOS - READ SIDE"
        INV_QUERY["📖 Inventory<br/>Query Handler"]
        RES_QUERY["📖 Reservation<br/>Query Handler"]
        SEARCH_QUERY["🔍 Search<br/>Query Handler"]
    end
    
    subgraph "EVENT BUS - KAFKA"
        KAFKA["📨 Apache Kafka<br/>Event Streaming Platform"]
        TOPICS["📋 Topics:<br/>• vehicle.created<br/>• vehicle.reserved<br/>• vehicle.sold<br/>• inspection.scheduled<br/>• payment.completed"]
    end
    
    subgraph "CAMADA DE DADOS - WRITE"
        INVDB[("🗄️ Inventory DB<br/>PostgreSQL<br/>Master")]
        RESDB[("🗄️ Reservation DB<br/>PostgreSQL<br/>Master")]
        PAYDB[("🗄️ Payment DB<br/>PostgreSQL<br/>Master")]
        INSPDB[("🗄️ Inspection DB<br/>PostgreSQL<br/>Master")]
    end
    
    subgraph "CAMADA DE DADOS - READ"
        ES[("🔎 Elasticsearch<br/>Search Index<br/>Denormalized<br/>Read Model")]
        REDIS[("💾 Redis Cluster<br/>Distributed Cache<br/>TTL: 5-15min<br/>Hit Rate: 80%")]
        INFLUX[("📊 InfluxDB<br/>Time-Series DB<br/>Analytics Data")]
    end
    
    subgraph "CAMADA DE WORKERS ASSÍNCRONOS"
        NOTIF["🔔 Notification<br/>Service<br/>Email/SMS/Push"]
        ANALYTICS["📊 Analytics<br/>Service<br/>Metrics/Events"]
        REPORT["📄 Report<br/>Generator<br/>PDF/Excel"]
        IMAGE["🖼️ Image<br/>Processor<br/>Resize/Optimize"]
    end
    
    subgraph "MESSAGE QUEUE SYSTEM"
        QUEUE["📬 RabbitMQ/SQS<br/>Task Queue"]
        DLQ["⚠️ Dead Letter<br/>Queue<br/>Failed Tasks"]
    end
    
    subgraph "SERVICE MESH - ISTIO"
        MESH["🕸️ Service Mesh<br/>Control Plane<br/>• Circuit Breaker<br/>• mTLS<br/>• Load Balancing<br/>• Retry Policies"]
        PROXY1["🔷 Envoy<br/>Sidecar"]
        PROXY2["🔷 Envoy<br/>Sidecar"]
        PROXY3["🔷 Envoy<br/>Sidecar"]
    end
    
    subgraph "OBSERVABILIDADE"
        JAEGER["🔍 Jaeger<br/>Distributed<br/>Tracing"]
        PROM["📈 Prometheus<br/>Metrics<br/>Collection"]
        GRAFANA["📊 Grafana<br/>Dashboards<br/>Visualization"]
        ALERT["🚨 Alerting<br/>PagerDuty<br/>Slack"]
    end
    
    subgraph "STORAGE"
        S3["☁️ S3/Cloud Storage<br/>• Vehicle Images<br/>• Documents<br/>• Backups"]
    end
    
    %% Fluxo de Requisição
    USER --> MOBILE
    USER --> WEB
    MOBILE --> DNS
    WEB --> DNS
    DNS --> CDN
    CDN --> APIGW
    CDN --> GRAPHQL
    
    %% Gateway Layer
    APIGW --> AUTH
    GRAPHQL --> AUTH
    AUTH --> AUTHDB
    
    %% Command Flow (Write)
    APIGW --> INV_CMD
    APIGW --> RES_CMD
    APIGW --> PAY_CMD
    APIGW --> INSP_CMD
    
    GRAPHQL --> INV_CMD
    GRAPHQL --> RES_CMD
    
    %% Query Flow (Read)
    APIGW --> INV_QUERY
    APIGW --> RES_QUERY
    APIGW --> SEARCH_QUERY
    
    GRAPHQL --> INV_QUERY
    GRAPHQL --> RES_QUERY
    GRAPHQL --> SEARCH_QUERY
    
    %% Write Side to Database
    INV_CMD --> INVDB
    RES_CMD --> RESDB
    PAY_CMD --> PAYDB
    INSP_CMD --> INSPDB
    
    %% Write Side to Event Bus
    INV_CMD -.publish events.-> KAFKA
    RES_CMD -.publish events.-> KAFKA
    PAY_CMD -.publish events.-> KAFKA
    INSP_CMD -.publish events.-> KAFKA
    
    KAFKA --> TOPICS
    
    %% Event Bus to Read Side
    TOPICS -.consume.-> ES
    TOPICS -.consume.-> REDIS
    TOPICS -.consume.-> INFLUX
    
    %% Read Side Queries
    INV_QUERY --> REDIS
    RES_QUERY --> REDIS
    SEARCH_QUERY --> ES
    REDIS -.cache miss.-> ES
    
    %% Event Bus to Workers
    TOPICS -.consume.-> NOTIF
    TOPICS -.consume.-> ANALYTICS
    TOPICS -.consume.-> REPORT
    TOPICS -.consume.-> IMAGE
    
    %% Workers to Queue
    NOTIF --> QUEUE
    REPORT --> QUEUE
    IMAGE --> QUEUE
    QUEUE -.failures.-> DLQ
    
    %% Analytics Flow
    ANALYTICS --> INFLUX
    
    %% Storage
    IMAGE --> S3
    REPORT --> S3
    
    %% Service Mesh
    MESH -.configure.-> PROXY1
    MESH -.configure.-> PROXY2
    MESH -.configure.-> PROXY3
    
    INV_CMD <--> PROXY1
    RES_CMD <--> PROXY2
    PAY_CMD <--> PROXY3
    
    PROXY1 <-.mTLS.-> PROXY2
    PROXY2 <-.mTLS.-> PROXY3
    
    %% Observability
    PROXY1 -.traces.-> JAEGER
    PROXY2 -.traces.-> JAEGER
    PROXY3 -.traces.-> JAEGER
    
    PROXY1 -.metrics.-> PROM
    PROXY2 -.metrics.-> PROM
    PROXY3 -.metrics.-> PROM
    
    PROM --> GRAFANA
    GRAFANA --> ALERT
    
    %% Styling
    classDef client fill:#e9ecef,stroke:#495057,stroke-width:2px
    classDef edge fill:#845ef7,stroke:#5f3dc4,stroke-width:3px,color:#fff
    classDef gateway fill:#ffd93d,stroke:#f4a261,stroke-width:3px
    classDef auth fill:#ff6b6b,stroke:#c92a2a,stroke-width:2px
    classDef writeService fill:#ff8787,stroke:#fa5252,stroke-width:2px
    classDef readService fill:#51cf66,stroke:#2f9e44,stroke-width:2px
    classDef eventBus fill:#a8dadc,stroke:#457b9d,stroke-width:4px
    classDef writeDB fill:#fa5252,stroke:#c92a2a,stroke-width:3px,color:#fff
    classDef readDB fill:#94d82d,stroke:#5c940d,stroke-width:3px
    classDef worker fill:#4ecdc4,stroke:#0a9396,stroke-width:2px
    classDef queue fill:#ffd93d,stroke:#f4a261,stroke-width:2px
    classDef mesh fill:#845ef7,stroke:#5f3dc4,stroke-width:2px
    classDef observability fill:#339af0,stroke:#1864ab,stroke-width:2px
    classDef storage fill:#a8dadc,stroke:#457b9d,stroke-width:2px
    
    class USER,MOBILE,WEB client
    class DNS,CDN edge
    class APIGW,GRAPHQL gateway
    class AUTH auth
    class INV_CMD,RES_CMD,PAY_CMD,INSP_CMD writeService
    class INV_QUERY,RES_QUERY,SEARCH_QUERY readService
    class KAFKA,TOPICS eventBus
    class INVDB,RESDB,PAYDB,INSPDB,AUTHDB writeDB
    class ES,REDIS,INFLUX readDB
    class NOTIF,ANALYTICS,REPORT,IMAGE worker
    class QUEUE,DLQ queue
    class MESH,PROXY1,PROXY2,PROXY3 mesh
    class JAEGER,PROM,GRAFANA,ALERT observability
    class S3 storage
```

---

## 📋 Legenda dos Componentes

### Camadas da Arquitetura

| Camada | Componentes | Responsabilidade |
|--------|-------------|------------------|
| **Cliente** | Mobile App, Web App | Interface do usuário |
| **Edge** | DNS, CDN | Roteamento global e cache de conteúdo estático |
| **Gateway** | API Gateway, GraphQL Gateway | Roteamento, autenticação, rate limiting |
| **Autenticação** | Auth Service | Gerenciamento de sessões e tokens |
| **Write Side** | Command Handlers | Processamento de comandos (CREATE, UPDATE, DELETE) |
| **Read Side** | Query Handlers | Processamento de queries (GET, SEARCH) |
| **Event Bus** | Kafka | Streaming de eventos entre serviços |
| **Write Database** | PostgreSQL (por serviço) | Fonte da verdade, dados normalizados |
| **Read Database** | Elasticsearch, Redis, InfluxDB | Modelos otimizados para leitura |
| **Workers** | Notification, Analytics, etc. | Processamento assíncrono |
| **Queue** | RabbitMQ/SQS | Fila de tarefas assíncronas |
| **Service Mesh** | Istio/Envoy | Resiliência, segurança, observabilidade |
| **Observabilidade** | Jaeger, Prometheus, Grafana | Monitoramento e debugging |

### Padrões Implementados

| Padrão | Onde é Usado | Benefício |
|--------|--------------|-----------|
| **CQRS** | Separação Write/Read Side | Escala independente de leitura e escrita |
| **Event-Driven** | Kafka Event Bus | Desacoplamento total entre serviços |
| **Database per Service** | Cada serviço tem seu DB | Isolamento e escala independente |
| **API Gateway** | Kong/AWS API Gateway | Centralização de cross-cutting concerns |
| **GraphQL Federation** | Apollo Gateway | Single request para múltiplos serviços |
| **Service Mesh** | Istio | Circuit breaker, mTLS, retry automático |
| **Cache Multi-Layer** | CDN → Redis → App | Performance e redução de latência |
| **Dead Letter Queue** | RabbitMQ DLQ | Resiliência em processamento assíncrono |
| **Saga Pattern** | Transações distribuídas | Consistência eventual |

### Fluxos Principais

#### 1️⃣ Fluxo de Leitura (Query)
```
User → CDN (cache) → API Gateway → Auth → Query Handler → Redis → Elasticsearch
```

#### 2️⃣ Fluxo de Escrita (Command)
```
User → API Gateway → Auth → Command Handler → Database → Kafka Event Bus → Consumers
```

#### 3️⃣ Fluxo de Evento
```
Command Handler → Kafka → [Inventory, Search, Notification, Analytics] (paralelo)
```

#### 4️⃣ Fluxo de Processamento Assíncrono
```
Service → Queue → Worker → DLQ (se falhar) → Alerting
```

---

## 🎯 Características Chave da Arquitetura

### ✅ Escalabilidade
- **Horizontal**: Todos os serviços podem escalar independentemente
- **Vertical**: Bancos de dados otimizados por tipo de carga
- **Global**: Sharding geográfico para baixa latência

### ✅ Resiliência
- **Circuit Breaker**: Service Mesh previne cascading failures
- **Retry Automático**: Com exponential backoff
- **Failover**: Multi-região com failover automático
- **DLQ**: Mensagens falhas não bloqueiam o sistema

### ✅ Performance
- **Cache Multi-Layer**: CDN (95% hit) → Redis (80% hit) → DB
- **CQRS**: Read model otimizado separadamente
- **Async Processing**: Operações pesadas em background

### ✅ Observabilidade
- **Distributed Tracing**: Jaeger rastreia requisições end-to-end
- **Metrics**: Prometheus coleta métricas de todos os serviços
- **Dashboards**: Grafana visualiza saúde do sistema
- **Alerting**: PagerDuty/Slack para incidentes

### ✅ Segurança
- **mTLS**: Service Mesh garante comunicação criptografada
- **Auth Centralizado**: JWT tokens validados no gateway
- **Rate Limiting**: Proteção contra abuse
- **Isolation**: Database per service previne vazamento de dados

---

## 📊 Métricas de Performance Esperadas

| Métrica | Antes | Depois | Melhoria |
|---------|-------|--------|----------|
| **Latência p99** | 500ms | 50ms | 🚀 10x |
| **Throughput** | 1k req/s | 100k req/s | 🚀 100x |
| **Disponibilidade** | 99.5% | 99.99% | ✅ 4 noves |
| **Cache Hit Rate** | 60% | 95% | 🚀 1.5x |
| **Recovery Time** | Horas | Minutos | 🚀 60x |
| **Deploy Frequency** | Semanal | Diário | 🚀 7x |

