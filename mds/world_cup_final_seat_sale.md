# System Design: Venda de Assentos para a Final da Copa do Mundo

## 1. Entendimento do Problema e Escopo

### Contexto
A final da Copa do Mundo é um dos eventos mais assistidos do planeta, com capacidade para ~90.000 pessoas no estádio. A venda de ingressos é um evento de altíssima demanda concentrada em um curto período de tempo, com picos extremos de tráfego.

### Requisitos Funcionais
- Usuários podem **visualizar** o mapa de assentos do estádio em tempo real
- Usuários podem **selecionar** assentos disponíveis
- Usuários podem **reservar temporariamente** um assento (hold) por até 10 minutos
- Usuários podem **comprar** o assento com pagamento integrado
- Usuários recebem **confirmação** por e-mail/SMS após a compra
- **Administradores** podem liberar lotes de assentos em datas específicas

### Requisitos Não Funcionais
- **Alta disponibilidade**: 99.99% uptime durante o período de venda
- **Consistência forte**: Nenhum assento pode ser vendido duas vezes (sem double-booking)
- **Baixa latência**: Seleção de assento < 200ms, confirmação de reserva < 500ms
- **Alta escalabilidade**: Suportar picos de 500.000 req/s no momento da abertura das vendas
- **Durabilidade**: Nenhuma transação confirmada pode ser perdida

### Estimativas de Capacidade

| Métrica | Valor |
|---|---|
| Total de assentos | 90.000 |
| Usuários simultâneos no pico | ~5.000.000 |
| Requisições no pico (abertura) | ~500.000 req/s |
| Duração do pico | ~15-30 minutos |
| Tamanho médio de payload | ~2KB |
| Bandwidth no pico | ~1 GB/s |
| Dados de assentos (estado) | ~90.000 × 100B = ~9 MB |

---

## 2. Arquitetura de Alto Nível

```mermaid
flowchart TD
    C(["🌐 Clientes\nWeb Browser / Mobile App"])
    CDN["🛡️ CDN / WAF\nCloudFront + Shield"]
    WR["⏳ Virtual Waiting Room\nQueue-it / Cloudflare"]
    GW["🔀 API Gateway\nRate Limiting · Auth · Load Balancing"]

    SV["👁️ Seat View Service\nleitura do mapa em tempo real"]
    BS["🎟️ Booking Service\nreserva e compra"]

    RC[("⚡ Redis Cluster\nestado dos assentos · locks · sessões")]
    LS["🔒 Seat Lock Service\nRedis Redlock"]

    PG[("🗄️ PostgreSQL Primary\nfonte de verdade · ACID")]
    REP[("📖 Read Replicas x2")]

    KF[["📨 Kafka\nbooking · payment · notification events"]]

    PAY["💳 Payment Service\nStripe / Adyen"]
    NOT["🔔 Notification Service\nEmail · SMS · Push"]

    C --> CDN --> WR --> GW
    GW --> SV
    GW --> BS
    SV --> RC
    BS --> LS --> RC
    RC --> PG
    BS --> PG
    PG --> REP
    BS --> KF
    KF --> PAY
    KF --> NOT
    PAY --> KF
```

---

## 3. Componentes Detalhados

### 3.1 Virtual Waiting Room (Sala de Espera Virtual)

**Por que é necessária?**
No momento da abertura das vendas, milhões de usuários tentam acessar simultaneamente. Sem controle, o sistema colapsaria.

**Como funciona:**
- Usuários entram em uma fila virtual antes de acessar o sistema de compra
- Cada usuário recebe um **token de posição** na fila
- O sistema libera usuários em lotes controlados (ex: 10.000/minuto)
- Usuários veem sua posição na fila em tempo real via **WebSocket/SSE**

**Ferramentas:** Queue-it, Cloudflare Waiting Room, ou implementação própria com Redis + WebSocket

---

### 3.2 API Gateway

**Responsabilidades:**
- **Autenticação/Autorização**: JWT tokens, OAuth 2.0
- **Rate Limiting**: Por IP e por usuário (ex: 10 req/s por usuário)
- **Roteamento**: Direciona para os microserviços corretos
- **DDoS Protection**: Integrado com WAF

**Configuração de Rate Limiting:**
```
- Visualizar mapa: 5 req/s por usuário
- Selecionar assento: 2 req/s por usuário  
- Confirmar compra: 1 req/10s por usuário
```

---

### 3.3 Seat View Service (Serviço de Visualização)

**Responsabilidade:** Servir o estado atual dos assentos (disponível, reservado, vendido)

**Estratégia de Cache:**
- Estado dos assentos armazenado no **Redis** (TTL curto: 1-5 segundos)
- Atualizações propagadas via **Pub/Sub do Redis** para todos os nós
- Clientes recebem atualizações em tempo real via **WebSocket**

**Fluxo de leitura:**
```
Cliente → API Gateway → Seat View Service → Redis Cache → (miss) → PostgreSQL
```

**Mapa de assentos via WebSocket:**
- Conexão persistente por usuário
- Servidor envia delta de mudanças (apenas assentos que mudaram de estado)
- Reconexão automática com backoff exponencial

---

### 3.4 Booking Service (Serviço de Reserva)

**É o componente mais crítico do sistema.** Responsável por garantir que nenhum assento seja vendido duas vezes.

**Fluxo de Reserva (Hold → Purchase):**

```
1. Usuário seleciona assento
2. Booking Service tenta adquirir lock distribuído no Redis (SETNX)
3. Se lock adquirido:
   a. Marca assento como HELD no Redis (TTL: 10 minutos)
   b. Persiste HOLD no PostgreSQL (status = 'held', expires_at = now + 10min)
   c. Retorna token de reserva para o usuário
4. Se lock não adquirido: retorna erro "assento indisponível"
5. Usuário completa pagamento (10 min)
6. Payment Service confirma pagamento
7. Booking Service atualiza status para SOLD no Redis e PostgreSQL
8. Publica evento no Kafka → Notification Service envia confirmação
```

**Expiração de Hold:**
- Job agendado (a cada 30s) verifica assentos com `expires_at < now` e status `held`
- Libera assentos expirados → atualiza Redis e PostgreSQL
- Publica evento de liberação para atualizar mapa em tempo real

---

### 3.5 Seat Lock Service (Distributed Lock)

**Problema:** Múltiplos servidores do Booking Service podem tentar reservar o mesmo assento simultaneamente.

**Solução: Redis Redlock**
```
- Chave: lock:seat:{seat_id}
- TTL: 5 segundos (tempo máximo para processar a reserva)
- Algoritmo: Redlock com quórum em múltiplos nós Redis
```

**Garantias:**
- Apenas um processo pode segurar o lock por vez
- Lock expira automaticamente se o processo falhar
- Retry com backoff exponencial em caso de falha

---

### 3.6 Banco de Dados (PostgreSQL)

**Schema Principal:**

```sql
-- Assentos
CREATE TABLE seats (
    id          UUID PRIMARY KEY,
    section     VARCHAR(10) NOT NULL,  -- ex: "A", "B", "VIP"
    row         VARCHAR(5) NOT NULL,
    number      INT NOT NULL,
    category    VARCHAR(20) NOT NULL,  -- 'standard', 'premium', 'vip'
    price       DECIMAL(10,2) NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'available',
    -- 'available', 'held', 'sold', 'blocked'
    held_by     UUID REFERENCES users(id),
    held_until  TIMESTAMP,
    sold_at     TIMESTAMP,
    version     INT NOT NULL DEFAULT 0,  -- para Optimistic Locking
    UNIQUE(section, row, number)
);

-- Reservas
CREATE TABLE bookings (
    id              UUID PRIMARY KEY,
    user_id         UUID NOT NULL REFERENCES users(id),
    seat_id         UUID NOT NULL REFERENCES seats(id),
    status          VARCHAR(20) NOT NULL,
    -- 'pending', 'confirmed', 'cancelled', 'expired'
    payment_id      VARCHAR(100),
    total_amount    DECIMAL(10,2) NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT now(),
    confirmed_at    TIMESTAMP,
    expires_at      TIMESTAMP
);

-- Usuários
CREATE TABLE users (
    id          UUID PRIMARY KEY,
    email       VARCHAR(255) UNIQUE NOT NULL,
    name        VARCHAR(255) NOT NULL,
    cpf         VARCHAR(14) UNIQUE,  -- ou documento nacional
    created_at  TIMESTAMP NOT NULL DEFAULT now()
);
```

**Optimistic Locking:**
```sql
UPDATE seats
SET status = 'held', held_by = $user_id, held_until = now() + interval '10 minutes',
    version = version + 1
WHERE id = $seat_id AND status = 'available' AND version = $expected_version;
-- Se 0 rows afetadas → conflito, assento já foi reservado
```

**Estratégia de Replicação:**
- 1 Primary (escrita) + 2 Read Replicas (leitura)
- Failover automático com Patroni ou RDS Multi-AZ
- WAL streaming para replicação síncrona

---

### 3.7 Cache Layer (Redis Cluster)

**Dados armazenados:**
| Chave | Valor | TTL |
|---|---|---|
| `seat:state:{seat_id}` | `{status, held_until}` | 15 min |
| `seat:map:section:{section}` | Array de estados | 2 seg |
| `lock:seat:{seat_id}` | `{process_id}` | 5 seg |
| `session:{token}` | `{user_id, cart}` | 30 min |
| `rate_limit:{user_id}` | contador | 1 min |

**Configuração:**
- Redis Cluster com 6 nós (3 primários + 3 réplicas)
- Persistência: AOF (Append-Only File) para durabilidade
- Eviction policy: `allkeys-lru`

---

### 3.8 Message Queue (Kafka)

**Tópicos:**

| Tópico | Produtores | Consumidores |
|---|---|---|
| `seat.held` | Booking Service | Notification Service |
| `seat.released` | Booking Service | Seat View Service |
| `payment.initiated` | Booking Service | Payment Service |
| `payment.confirmed` | Payment Service | Booking Service |
| `payment.failed` | Payment Service | Booking Service |
| `booking.confirmed` | Booking Service | Notification Service, Analytics |

**Configuração:**
- 3 brokers Kafka com replicação fator 3
- Retenção: 7 dias
- Particionamento por `seat_id` (garante ordem por assento)

---

### 3.9 Payment Service

**Integração com gateway de pagamento (Stripe/Adyen):**

```
Booking Service → Payment Service → Stripe API
                                  ↓
                            Webhook callback
                                  ↓
                         Payment Service → Kafka → Booking Service
```

**Tratamento de falhas:**
- **Timeout**: Se pagamento não confirmado em 10 min → cancela reserva
- **Retry**: Tentativas com backoff exponencial (3x)
- **Idempotência**: Cada tentativa usa `idempotency_key` único
- **Reconciliação**: Job diário compara registros locais com gateway

---

### 3.10 Notification Service

**Canais:**
- **Email**: AWS SES / SendGrid (confirmação de compra, ingresso digital)
- **SMS**: Twilio / AWS SNS (código de confirmação)
- **Push**: Firebase Cloud Messaging (app mobile)

**Ingresso Digital:**
- QR Code gerado com assinatura criptográfica (HMAC-SHA256)
- Armazenado em S3 + CloudFront para download
- Verificação offline possível no dia do evento

---

## 4. Fluxos Críticos

### 4.1 Fluxo de Compra Completo

```mermaid
sequenceDiagram
    actor U as Usuário
    participant GW as API Gateway
    participant BS as Booking Service
    participant RD as Redis
    participant PG as PostgreSQL
    participant KF as Kafka
    participant PAY as Payment Service

    U->>GW: Seleciona assento
    GW->>BS: POST /seats/{id}/hold
    BS->>RD: SETNX lock:seat:{id}
    RD-->>BS: OK (lock adquirido)
    BS->>PG: UPDATE seat SET status='held', held_until=now+10min WHERE version=$v
    PG-->>BS: 1 row updated
    BS->>RD: SET seat:state:{id} held (TTL 10min)
    BS->>RD: DEL lock:seat:{id}
    BS-->>U: 200 OK + booking_token

    U->>GW: Confirma pagamento
    GW->>BS: POST /bookings/{token}/pay
    BS->>KF: Publish payment.initiated
    KF->>PAY: payment.initiated
    PAY-->>KF: Publish payment.confirmed
    KF->>BS: payment.confirmed
    BS->>PG: UPDATE seat SET status='sold'
    BS->>RD: SET seat:state:{id} sold
    BS->>KF: Publish booking.confirmed
    BS-->>U: 200 OK + confirmação
```

### 4.2 Fluxo de Expiração de Hold

```mermaid
flowchart TD
    SCH(["⏰ Scheduler\na cada 30 segundos"])
    Q["SELECT seats\nWHERE status='held'\nAND held_until < now()"]
    CHK{"Assentos\nexpirados?"}
    UPD["UPDATE seats\nSET status='available'"]
    DEL["DEL seat:state no Redis"]
    PUB["Publish Kafka\nseat.released"]
    SVS["Seat View Service\natualiza mapa em tempo real"]
    END(["✅ Fim do ciclo"])

    SCH --> Q --> CHK
    CHK -- Sim --> UPD --> DEL --> PUB --> SVS --> END
    CHK -- Não --> END
```

---

## 5. Estratégias para Alta Disponibilidade

### 5.1 Prevenção de Double-Booking

**Camada 1: Redis Distributed Lock (Redlock)**
- Primeira linha de defesa, baixa latência

**Camada 2: Optimistic Locking no PostgreSQL**
- Coluna `version` na tabela `seats`
- UPDATE falha se `version` não bater → retry ou erro

**Camada 3: Constraint de Banco**
```sql
-- Constraint que garante unicidade de venda
CREATE UNIQUE INDEX idx_seat_sold ON seats(id) WHERE status = 'sold';
```

### 5.2 Circuit Breaker

Implementado entre todos os serviços:
- **Closed**: Requisições passam normalmente
- **Open**: Falhas acima do threshold → retorna erro imediatamente
- **Half-Open**: Testa se serviço se recuperou

**Biblioteca:** Resilience4j / Hystrix

### 5.3 Graceful Degradation

| Componente com falha | Comportamento degradado |
|---|---|
| Redis Cache | Leitura direta no PostgreSQL (mais lento, mas funcional) |
| Notification Service | Compra confirmada, notificação enviada depois |
| Payment Service | Reserva mantida, usuário redirecionado para retry |
| Read Replica | Leitura no Primary (maior carga, mas funcional) |

---

## 6. Escalabilidade

### 6.1 Horizontal Scaling

```mermaid
flowchart TD
    LB["⚖️ Load Balancer\nAWS ALB / NGINX"]
    P1["Booking Service\nPod 1"]
    P2["Booking Service\nPod 2"]
    PN["Booking Service\nPod N"]
    AS{"🔄 Auto Scaler\nHPA / KEDA"}
    M1["CPU > 70%"]
    M2["Latência p99 > 500ms"]
    M3["Kafka lag > 10k msgs"]

    LB --> P1 & P2 & PN
    M1 & M2 & M3 --> AS
    AS -- "adiciona pods" --> LB
```

### 6.2 Database Sharding (se necessário)

Para eventos maiores ou múltiplos estádios:
- Shard por `section` do estádio (A-F → Shard 1, G-L → Shard 2, etc.)
- Cada shard tem seu próprio Primary + Replicas

### 6.3 Estimativa de Infraestrutura no Pico

| Componente | Instâncias | Tipo |
|---|---|---|
| API Gateway | 10 | c5.2xlarge |
| Booking Service | 50 | c5.xlarge |
| Seat View Service | 20 | c5.large |
| Redis Cluster | 6 nós | r6g.xlarge |
| PostgreSQL Primary | 1 | r6g.4xlarge |
| PostgreSQL Replica | 2 | r6g.2xlarge |
| Kafka Brokers | 3 | r6g.2xlarge |

---

## 7. Segurança

### 7.1 Prevenção de Fraude e Bots
- **CAPTCHA** na entrada da fila virtual
- **Fingerprinting** de dispositivo (FingerprintJS)
- **Limite de ingressos por CPF/documento**: máximo 4 por pessoa
- **Análise comportamental**: detecção de padrões de bot (velocidade de clique, movimentos de mouse)
- **Blacklist de IPs** suspeitos via WAF

### 7.2 Segurança dos Dados
- **TLS 1.3** em todas as comunicações
- **Dados de pagamento**: nunca armazenados localmente (PCI DSS compliance via tokenização)
- **PII**: criptografado em repouso (AES-256)
- **Tokens JWT**: expiração curta (15 min) + refresh tokens

### 7.3 Autenticação
- OAuth 2.0 + OpenID Connect
- MFA obrigatório para compras
- Rate limiting por usuário autenticado

---

## 8. Monitoramento e Observabilidade

### 8.1 Métricas Chave (SLIs/SLOs)

| Métrica | SLO |
|---|---|
| Disponibilidade | 99.99% |
| Latência de seleção de assento (p99) | < 200ms |
| Latência de confirmação de reserva (p99) | < 500ms |
| Taxa de double-booking | 0% |
| Taxa de sucesso de pagamento | > 99.5% |

### 8.2 Stack de Observabilidade

```mermaid
flowchart TD
    APP["📦 Aplicações\nOpenTelemetry SDK"]
    PROM["📊 Prometheus\nMétricas"]
    JAE["🔍 Jaeger\nTraces"]
    ELK["📋 ELK Stack\nLogs"]
    GRA["📈 Grafana\nDashboards"]
    PD["🚨 PagerDuty\nAlertas"]

    APP --> PROM & JAE & ELK
    PROM & JAE & ELK --> GRA
    GRA --> PD
```

### 8.3 Alertas Críticos
- Double-booking detectado → **P0, alerta imediato**
- Taxa de erro > 1% → **P1**
- Latência p99 > 1s → **P1**
- Redis down → **P0**
- Kafka lag > 10k mensagens → **P2**

---

## 9. Diagrama de Sequência: Compra de Ingresso

```mermaid
sequenceDiagram
    actor U as Usuário
    participant WR as Waiting Room
    participant GW as API Gateway
    participant BS as Booking Service
    participant RD as Redis
    participant PG as PostgreSQL
    participant PAY as Payment GW
    participant KF as Kafka

    U->>WR: Entra na fila
    WR-->>U: Token de posição

    U->>GW: Seleciona assento
    GW->>BS: POST /seats/{id}/hold
    BS->>RD: SETNX lock:seat:{id}
    RD-->>BS: OK
    BS->>PG: UPDATE seat status='held'
    PG-->>BS: 1 row updated
    BS->>RD: SET seat:state held (TTL 10min)
    BS->>RD: DEL lock:seat:{id}
    BS-->>U: booking_token

    U->>GW: Confirma pagamento
    GW->>BS: POST /bookings/{token}/pay
    BS->>PAY: Processa pagamento
    PAY-->>BS: Confirmado
    BS->>PG: UPDATE seat status='sold'
    BS->>KF: Publish booking.confirmed
    BS-->>U: ✅ Confirmação + QR Code
```

---

## 10. Trade-offs e Decisões de Design

| Decisão | Alternativa | Motivo da Escolha |
|---|---|---|
| Redis Redlock para locks | Locks no PostgreSQL | Menor latência, não sobrecarrega o DB |
| Kafka para eventos | RabbitMQ | Maior throughput, replay de mensagens, particionamento |
| PostgreSQL | DynamoDB | Transações ACID, queries complexas, familiaridade |
| Optimistic Locking | Pessimistic Locking | Menor contenção, melhor performance em leitura |
| WebSocket para mapa | Polling | Menor latência, menos requisições |
| Virtual Waiting Room | Sem fila | Protege o sistema de sobrecarga no pico |
| Hold de 10 minutos | Hold permanente | Libera assentos de usuários que desistem |

---

## 11. Pontos de Falha e Mitigações

| Ponto de Falha | Impacto | Mitigação |
|---|---|---|
| Redis down | Locks não funcionam | Fallback para DB locks + circuit breaker |
| PostgreSQL Primary down | Escritas falham | Failover automático (< 30s) com Patroni |
| Kafka down | Eventos perdidos | Retry com dead letter queue, idempotência |
| Payment Gateway down | Compras falham | Múltiplos gateways (Stripe + Adyen) |
| Serviço de notificação down | Emails não enviados | Retry assíncrono, compra não é bloqueada |
| DDoS attack | Sistema indisponível | WAF + CloudFlare + Virtual Waiting Room |

---

## 12. Resumo da Arquitetura

```mermaid
flowchart TB
    subgraph L1 ["🛡️ PROTEÇÃO"]
        CDN["CDN + WAF + DDoS Protection"]
        WR["Virtual Waiting Room"]
    end
    subgraph L2 ["🔀 ENTRADA"]
        GW["API Gateway — Auth · Rate Limit · Routing"]
    end
    subgraph L3 ["⚙️ SERVIÇOS"]
        direction LR
        SV["Seat View"] --- BS["Booking"] --- PAY["Payment"] --- NOT["Notification"]
    end
    subgraph L4 ["⚡ CACHE"]
        RD["Redis Cluster — estado · locks · sessões"]
    end
    subgraph L5 ["📨 MENSAGERIA"]
        KF["Kafka — eventos assíncronos · desacoplamento"]
    end
    subgraph L6 ["🗄️ DADOS"]
        PG["PostgreSQL — fonte de verdade · ACID"]
    end
    subgraph L7 ["📊 OBSERVABILIDADE"]
        OBS["Prometheus · Jaeger · ELK · Grafana · PagerDuty"]
    end

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
    L3 & L4 & L5 & L6 --> L7
```

**Princípios-chave:**
- ✅ Consistência forte para vendas (sem double-booking)
- ✅ Alta disponibilidade com graceful degradation
- ✅ Escalabilidade horizontal em todos os serviços
- ✅ Proteção contra bots e fraudes
- ✅ Observabilidade completa
