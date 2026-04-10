# 💳 Guia Completo: System Design de Processamento de Pagamentos Global (PayPal)

> **Baseado no vídeo:** [System Design Global Payment Processing | Paypal](https://youtu.be/7MXV7RfNtv0)  
> **Canal:** ByteMonk | **Duração:** 22:22 | **Visualizações:** 112.490

---

## 📋 Índice

1. [Visão Geral](#visão-geral)
2. [Requisitos do Sistema](#requisitos-do-sistema)
3. [Arquitetura de Alto Nível](#arquitetura-de-alto-nível)
4. [Gateway vs Processador de Pagamento](#gateway-vs-processador)
5. [Camadas da Arquitetura](#camadas-da-arquitetura)
6. [Fluxo de Transação Completo](#fluxo-de-transação)
7. [Padrões de Resiliência](#padrões-de-resiliência)
8. [Segurança e Performance](#segurança-e-performance)

---

## 🎯 Visão Geral

Este vídeo explora como construir um **sistema de pagamento global** capaz de processar milhões de transações por dia, similar ao PayPal. O foco está em:

- ✅ **Alta Disponibilidade** (99.99% uptime)
- ✅ **Escalabilidade** (milhões de transações/dia)
- ✅ **Segurança** (PCI-DSS compliance)
- ✅ **Baixa Latência** (< 500ms por transação)

---

## 📊 Requisitos do Sistema

### Requisitos Funcionais
```mermaid
graph LR
    A[Usuário] --> B[Criar Conta]
    A --> C[Adicionar Métodos de Pagamento]
    A --> D[Processar Pagamentos]
    A --> E[Verificar Histórico]
    A --> F[Receber Notificações]
```

### Requisitos Não-Funcionais

| Requisito | Meta | Importância |
|-----------|------|-------------|
| **Disponibilidade** | 99.99% | 🔴 Crítico |
| **Latência** | < 500ms | 🔴 Crítico |
| **Throughput** | 10K TPS | 🟡 Alto |
| **Consistência** | Forte (pagamentos) | 🔴 Crítico |
| **Segurança** | PCI-DSS Level 1 | 🔴 Crítico |

> [!IMPORTANT]
> **Idempotência** é fundamental: um pagamento NUNCA pode ser processado duas vezes, mesmo em caso de retry!

---

## 🏗️ Arquitetura de Alto Nível

```mermaid
graph TB
    subgraph "Camada de Cliente"
        A[Web App]
        B[Mobile App]
        C[API Merchants]
    end
    
    subgraph "Load Balancer + CDN"
        LB[Load Balancer]
        CDN[CDN/Cache]
    end
    
    subgraph "Camada de Serviço"
        D[API Gateway]
        E[Auth Service]
        F[Payment Gateway]
        G[User Service]
        H[Account Service]
        I[Transaction Service]
        J[Fraud Detection]
        K[Notification Service]
    end
    
    subgraph "Camada de Dados"
        L[(User DB)]
        M[(Account DB)]
        N[(Payment DB)]
        O[(Transaction DB)]
        P[Cache Redis]
        Q[Message Queue]
    end
    
    subgraph "Externos"
        R[Payment Processors]
        S[Banks]
    end
    
    A --> LB
    B --> LB
    C --> LB
    LB --> D
    D --> E
    D --> F
    F --> G
    F --> H
    F --> I
    F --> J
    I --> K
    
    G --> L
    H --> M
    F --> N
    I --> O
    
    F --> P
    I --> Q
    
    F --> R
    R --> S
```

### Divisão em 3 Camadas

1. **Camada de Cliente**: Interfaces (Web, Mobile, APIs)
2. **Camada de Serviço**: Microserviços com lógica de negócio
3. **Camada de Dados**: Bancos de dados segregados por domínio

---

## 🔄 Gateway vs Processador de Pagamento {#gateway-vs-processador}

Esta é uma das partes **mais importantes** do vídeo! Muitos confundem esses conceitos.

```mermaid
graph LR
    subgraph "Seu Sistema"
        A[Payment Gateway]
    end
    
    subgraph "Terceiros"
        B[Payment Processor 1<br/>Stripe]
        C[Payment Processor 2<br/>Adyen]
        D[Payment Processor 3<br/>Square]
    end
    
    subgraph "Sistema Financeiro"
        E[Visa Network]
        F[Mastercard Network]
        G[Banco Emissor]
    end
    
    A -->|Roteamento Inteligente| B
    A --> C
    A --> D
    
    B --> E
    C --> F
    D --> E
    
    E --> G
    F --> G
```

### Payment Gateway (Seu Sistema)

| Responsabilidade | Descrição |
|------------------|-----------|
| **Orquestração** | Decide QUAL processador usar |
| **Roteamento** | Envia para o processador correto |
| **Retry Logic** | Tenta novamente em caso de falha |
| **Fallback** | Usa processador alternativo se um falhar |
| **Agregação** | Unifica APIs de múltiplos processadores |

> [!NOTE]
> **Comunicação Síncrona vs Assíncrona**
> 
> O fluxo **Gateway → Processor → Banco** é **SÍNCRONO**:
> - O Payment Gateway **aguarda** a resposta do Processor
> - O Processor **aguarda** a resposta do banco
> - O usuário recebe resposta imediata (aprovado/negado)
> - Timeout típico: 5-10 segundos
> 
> Porém, **após** a transação ser completada, há fluxos **ASSÍNCRONOS**:
> - ✉️ Envio de notificações (email, push, SMS)
> - 📊 Atualização de analytics
> - 🔍 Análise de fraude pós-transação
> - 💾 Sincronização de dados entre serviços
> 
> Esses processos assíncronos usam **Message Queues** (Kafka, RabbitMQ) para não bloquear a resposta ao usuário.

### Payment Processor (Terceiros - Stripe, Adyen, etc.)

| Responsabilidade | Descrição |
|------------------|-----------|
| **Comunicação com Bancos** | Fala com redes Visa/Mastercard |
| **Autorização** | Verifica se há saldo disponível |
| **Captura** | Efetiva a cobrança |
| **Compliance** | Garante PCI-DSS |

> [!TIP]
> **Analogia:** O Gateway é como um **roteador de internet** que decide qual caminho usar. O Processor é como o **provedor de internet** que realmente faz a conexão.

---

## 🧩 Camadas da Arquitetura

### 1️⃣ Camada de Cliente

```mermaid
graph LR
    A[Web Browser] -->|HTTPS| B[CDN]
    C[Mobile App] -->|HTTPS| B
    D[Merchant API] -->|HTTPS| B
    
    B --> E[Load Balancer]
    E --> F[API Gateway]
```

**Características:**
- CDN para assets estáticos
- Load Balancer com health checks
- Rate limiting no API Gateway

### 2️⃣ Camada de Serviço (Microserviços)

```mermaid
graph TB
    subgraph "Core Services"
        A[Auth Service]
        B[User Service]
        C[Account Service]
        D[Payment Gateway]
        E[Transaction Service]
    end
    
    subgraph "Supporting Services"
        F[Fraud Detection]
        G[Notification Service]
        H[Analytics Service]
    end
    
    subgraph "Infrastructure"
        I[Service Mesh]
        J[Circuit Breaker]
        K[Message Queue]
    end
    
    A -.->|JWT| B
    B --> C
    D --> E
    D --> F
    E --> G
    E --> K
    
    I -.->|Observability| A
    I -.->|Observability| D
    J -.->|Resilience| D
```

#### Database per Service Pattern

> [!IMPORTANT]
> Cada microserviço tem seu **próprio banco de dados** para garantir baixo acoplamento!

```mermaid
graph TB
    subgraph "User Service"
        A[User Service] --> B[(User DB<br/>PostgreSQL)]
    end
    
    subgraph "Account Service"
        C[Account Service] --> D[(Account DB<br/>PostgreSQL)]
    end
    
    subgraph "Payment Service"
        E[Payment Service] --> F[(Payment DB<br/>PostgreSQL)]
    end
    
    subgraph "Transaction Service"
        G[Transaction Service] --> H[(Transaction DB<br/>Cassandra)]
    end
    
    subgraph "Fraud Service"
        I[Fraud Detection] --> J[(Fraud DB<br/>MongoDB)]
    end
```

**Escolha de Bancos de Dados:**

| Serviço | Banco | Justificativa |
|---------|-------|---------------|
| User/Account | PostgreSQL | ACID, relacional, consistência forte |
| Transaction | Cassandra | Alta escrita, particionamento, histórico |
| Fraud Detection | MongoDB | Documentos flexíveis, análise em tempo real |
| Cache | Redis | Baixa latência, sessões, rate limiting |

---

## 🔄 Fluxo de Transação Completo {#fluxo-de-transação}

### Sequência Detalhada: Compra de $100

```mermaid
sequenceDiagram
    participant U as Usuário
    participant API as API Gateway
    participant Auth as Auth Service
    participant PG as Payment Gateway
    participant Fraud as Fraud Detection
    participant TS as Transaction Service
    participant Proc as Payment Processor
    participant Bank as Banco
    participant Queue as Message Queue
    participant Notif as Notification Service
    
    U->>API: POST /payments {amount: 100}
    API->>Auth: Validate JWT Token
    Auth-->>API: ✅ Token válido
    
    API->>PG: Process Payment Request
    
    Note over PG: Gera Idempotency Key
    
    PG->>Fraud: Check Transaction
    Fraud-->>PG: ✅ Score: 0.95 (Safe)
    
    PG->>TS: Create Transaction (PENDING)
    TS-->>PG: Transaction ID: tx_123
    
    PG->>Proc: Authorize Payment
    Proc->>Bank: Check Funds
    Bank-->>Proc: ✅ Authorized
    Proc-->>PG: Authorization Code
    
    PG->>TS: Update Status (AUTHORIZED)
    
    PG->>Proc: Capture Payment
    Proc->>Bank: Transfer Funds
    Bank-->>Proc: ✅ Captured
    Proc-->>PG: Confirmation
    
    PG->>TS: Update Status (COMPLETED)
    TS->>Queue: Publish PaymentCompleted Event
    
    Queue->>Notif: Consume Event
    Notif->>U: 📧 Email: Payment Successful
    Notif->>U: 📱 Push: $100 charged
    
    PG-->>API: Success Response
    API-->>U: 200 OK {status: "completed"}
```

### Estados de uma Transação

```mermaid
stateDiagram-v2
    [*] --> PENDING: Criar Transação
    PENDING --> AUTHORIZED: Autorização OK
    PENDING --> FAILED: Autorização Negada
    AUTHORIZED --> COMPLETED: Captura OK
    AUTHORIZED --> FAILED: Captura Falhou
    AUTHORIZED --> CANCELLED: Timeout/Cancelamento
    COMPLETED --> REFUNDED: Estorno
    FAILED --> [*]
    CANCELLED --> [*]
    REFUNDED --> [*]
    COMPLETED --> [*]
```

---

## 🛡️ Padrões de Resiliência {#padrões-de-resiliência}

### 1. Circuit Breaker Pattern

```mermaid
stateDiagram-v2
    [*] --> CLOSED: Início
    CLOSED --> OPEN: Falhas > Threshold
    OPEN --> HALF_OPEN: Timeout Expirou
    HALF_OPEN --> CLOSED: Requisição OK
    HALF_OPEN --> OPEN: Requisição Falhou
    
    note right of CLOSED
        Requisições passam normalmente
        Conta falhas
    end note
    
    note right of OPEN
        Bloqueia requisições
        Retorna erro imediatamente
        Aguarda timeout
    end note
    
    note right of HALF_OPEN
        Permite 1 requisição teste
        Se OK: volta ao CLOSED
        Se FAIL: volta ao OPEN
    end note
```

**Exemplo de Configuração:**
```javascript
{
  failureThreshold: 5,        // Abre após 5 falhas
  successThreshold: 2,        // Fecha após 2 sucessos
  timeout: 60000,             // 60s antes de tentar novamente
  halfOpenRequests: 3         // 3 requisições em HALF_OPEN
}
```

### 2. Retry Pattern com Exponential Backoff

```mermaid
graph LR
    A[Tentativa 1] -->|Falhou| B[Wait 1s]
    B --> C[Tentativa 2]
    C -->|Falhou| D[Wait 2s]
    D --> E[Tentativa 3]
    E -->|Falhou| F[Wait 4s]
    F --> G[Tentativa 4]
    G -->|Falhou| H[Wait 8s]
    H --> I[Tentativa 5]
    I -->|Falhou| J[❌ Desiste]
    
    C -->|Sucesso| K[✅ OK]
    E -->|Sucesso| K
    G -->|Sucesso| K
    I -->|Sucesso| K
```

**Fórmula:** `wait_time = base_delay * (2 ^ attempt_number) + random_jitter`

### 3. Idempotency Pattern

> [!CAUTION]
> **Problema:** E se o usuário clicar "Pagar" duas vezes? Ou se houver retry automático?

**Solução: Idempotency Key**

```mermaid
sequenceDiagram
    participant C as Cliente
    participant S as Servidor
    participant DB as Database
    participant Cache as Redis Cache
    
    C->>S: POST /payment<br/>Idempotency-Key: abc123
    S->>Cache: GET idempotency:abc123
    Cache-->>S: null (primeira vez)
    
    S->>DB: INSERT transaction
    S->>Cache: SET idempotency:abc123 = {result}
    S-->>C: 200 OK {tx_id: 1}
    
    Note over C: Usuário clica novamente!
    
    C->>S: POST /payment<br/>Idempotency-Key: abc123
    S->>Cache: GET idempotency:abc123
    Cache-->>S: {tx_id: 1, status: completed}
    S-->>C: 200 OK {tx_id: 1}<br/>(mesmo resultado, sem duplicar)
```

**Implementação:**
```python
def process_payment(request, idempotency_key):
    # Verifica se já processamos esta requisição
    cached_result = redis.get(f"idempotency:{idempotency_key}")
    if cached_result:
        return cached_result  # Retorna resultado anterior
    
    # Processa normalmente
    result = execute_payment(request)
    
    # Armazena resultado por 24h
    redis.setex(f"idempotency:{idempotency_key}", 86400, result)
    
    return result
```

### 4. Saga Pattern (Transações Distribuídas)

**Problema:** Como garantir consistência entre múltiplos serviços sem transações ACID distribuídas?

```mermaid
sequenceDiagram
    participant O as Order Service
    participant P as Payment Service
    participant I as Inventory Service
    participant S as Shipping Service
    
    Note over O,S: SAGA: Process Order
    
    O->>O: 1. Create Order (PENDING)
    O->>P: 2. Reserve Payment
    P-->>O: ✅ Payment Reserved
    
    O->>I: 3. Reserve Inventory
    I-->>O: ❌ Out of Stock!
    
    Note over O,S: COMPENSAÇÃO (Rollback)
    
    O->>P: 4. Cancel Payment Reservation
    P-->>O: ✅ Payment Cancelled
    
    O->>O: 5. Mark Order as FAILED
    O-->>O: ❌ Order Cancelled
```

**Saga com Sucesso:**
```mermaid
graph LR
    A[Create Order] --> B[Reserve Payment]
    B --> C[Reserve Inventory]
    C --> D[Create Shipment]
    D --> E[Confirm Payment]
    E --> F[✅ Order Complete]
    
    style F fill:#90EE90
```

**Saga com Falha e Compensação:**
```mermaid
graph LR
    A[Create Order] --> B[Reserve Payment]
    B --> C[Reserve Inventory]
    C --> D[Create Shipment]
    D -->|FAIL| E[Cancel Shipment]
    E --> F[Release Inventory]
    F --> G[Refund Payment]
    G --> H[❌ Order Cancelled]
    
    style H fill:#FFB6C6
```

---

## 🔐 Segurança e Performance {#segurança-e-performance}

### Medidas de Segurança

```mermaid
graph TB
    subgraph "Camadas de Segurança"
        A[1. TLS/HTTPS] --> B[2. API Gateway]
        B --> C[3. Authentication JWT]
        C --> D[4. Authorization RBAC]
        D --> E[5. Encryption at Rest]
        E --> F[6. Fraud Detection]
        F --> G[7. Audit Logs]
    end
```

| Camada | Tecnologia | Objetivo |
|--------|------------|----------|
| **Transporte** | TLS 1.3 | Criptografia em trânsito |
| **Autenticação** | JWT + OAuth 2.0 | Identificar usuário |
| **Autorização** | RBAC | Controlar acesso |
| **Dados** | AES-256 | Criptografia em repouso |
| **Fraude** | ML Models | Detectar anomalias |
| **Compliance** | PCI-DSS | Padrões da indústria |

### Otimizações de Performance

#### 1. Caching Strategy

```mermaid
graph TB
    A[Request] --> B{Cache Hit?}
    B -->|Yes| C[Return from Redis<br/>~5ms]
    B -->|No| D[Query Database<br/>~50ms]
    D --> E[Store in Cache<br/>TTL: 5min]
    E --> F[Return to Client]
    C --> F
```

**O que cachear:**
- ✅ Dados de usuário (profile, preferências)
- ✅ Taxas de conversão de moeda
- ✅ Configurações do sistema
- ❌ Saldo de conta (dados críticos)
- ❌ Transações recentes

#### 2. Database Sharding

```mermaid
graph TB
    subgraph "Application Layer"
        A[Payment Service]
    end
    
    subgraph "Sharding Logic"
        B[Shard Router<br/>Hash user_id % 4]
    end
    
    subgraph "Database Shards"
        C[(Shard 0<br/>Users 0-24%)]
        D[(Shard 1<br/>Users 25-49%)]
        E[(Shard 2<br/>Users 50-74%)]
        F[(Shard 3<br/>Users 75-100%)]
    end
    
    A --> B
    B -->|user_id % 4 = 0| C
    B -->|user_id % 4 = 1| D
    B -->|user_id % 4 = 2| E
    B -->|user_id % 4 = 3| F
```

**Estratégias de Sharding:**

| Estratégia | Quando Usar | Prós | Contras |
|------------|-------------|------|---------|
| **Hash-based** | Distribuição uniforme | Simples, balanceado | Difícil rebalancear |
| **Range-based** | Dados ordenados | Queries por range | Hotspots possíveis |
| **Geographic** | Usuários globais | Baixa latência regional | Complexidade |

#### 3. Load Balancing

```mermaid
graph TB
    A[Client Requests] --> B[Global Load Balancer<br/>DNS Round Robin]
    
    B --> C[Region: US-EAST]
    B --> D[Region: EU-WEST]
    B --> E[Region: ASIA-PACIFIC]
    
    C --> F[LB: Round Robin]
    F --> G[Server 1]
    F --> H[Server 2]
    F --> I[Server 3]
    
    D --> J[LB: Least Connections]
    J --> K[Server 4]
    J --> L[Server 5]
    
    E --> M[LB: Weighted]
    M --> N[Server 6<br/>Weight: 3]
    M --> O[Server 7<br/>Weight: 1]
```

---

## 📈 Métricas e Monitoramento

### KPIs Críticos

```mermaid
graph LR
    subgraph "Business Metrics"
        A[Transaction Volume]
        B[Success Rate]
        C[Revenue]
    end
    
    subgraph "Technical Metrics"
        D[Latency P95]
        E[Error Rate]
        F[Throughput]
    end
    
    subgraph "Security Metrics"
        G[Fraud Rate]
        H[Failed Auth]
        I[Anomalies]
    end
```

**Alertas Configurados:**

| Métrica | Threshold | Ação |
|---------|-----------|------|
| Error Rate | > 1% | 🔴 PagerDuty |
| Latency P95 | > 500ms | 🟡 Slack Alert |
| Fraud Score | > 0.8 | 🔴 Block + Review |
| CPU Usage | > 80% | 🟡 Auto-scale |

---

## 🎓 Conceitos-Chave para Estudar

### 1. **Idempotência**
- Garantir que operações podem ser repetidas sem efeitos colaterais
- Usar idempotency keys em todas as operações críticas

### 2. **Eventual Consistency**
- Aceitar que dados podem estar temporariamente inconsistentes
- Usar eventos para sincronização assíncrona

### 3. **CAP Theorem**
- **C**onsistency, **A**vailability, **P**artition Tolerance
- Para pagamentos: escolhemos C + P (sacrificamos A em caso de partição)

### 4. **Two-Phase Commit vs Saga**
- 2PC: bloqueante, não escala
- Saga: assíncrono, escalável, mais complexo

### 5. **PCI-DSS Compliance**
- Nunca armazenar CVV
- Tokenizar dados de cartão
- Criptografar dados sensíveis

---

## 🚀 Próximos Passos

Para aprofundar seu conhecimento:

1. **Implemente um mini-projeto:**
   - Sistema de pagamento simplificado
   - Use Stripe como processor
   - Implemente idempotency e retry

2. **Estude casos reais:**
   - [Stripe Engineering Blog](https://stripe.com/blog/engineering)
   - [PayPal Tech Blog](https://medium.com/paypal-tech)
   - [Square Engineering](https://developer.squareup.com/blog)

3. **Pratique design:**
   - Desenhe diagramas de sequência
   - Calcule throughput e latência
   - Modele banco de dados

---

## 📚 Recursos Adicionais

- 📖 [Designing Data-Intensive Applications](https://dataintensive.net/) - Martin Kleppmann
- 📖 [Building Microservices](https://www.oreilly.com/library/view/building-microservices-2nd/9781492034018/) - Sam Newman
- 🎥 [ByteMonk YouTube Channel](https://www.youtube.com/@ByteMonk)
- 🔗 [System Design Primer](https://github.com/donnemartin/system-design-primer)

---

**Criado em:** 2026-02-16  
**Baseado em:** [System Design Global Payment Processing | Paypal](https://youtu.be/7MXV7RfNtv0)
