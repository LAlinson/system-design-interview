# Arquitetura Orientada a Eventos - Mercado Pago

Este documento apresenta diagramas e simulações de como o **Mercado Pago** utiliza Event-Driven Architecture (EDA) para processar pagamentos em escala.

---

## 📊 Diagrama 1: Arquitetura EDA - Visão Geral

```mermaid
graph TB
    subgraph "Produtores de Eventos"
        A[API Gateway]
        B[Serviço de Pagamentos]
        C[Serviço de Transações]
        D[Serviço de Usuários]
    end
    
    subgraph "Event Bus / Message Broker"
        E[Apache Kafka / RabbitMQ]
    end
    
    subgraph "Consumidores de Eventos"
        F[Serviço de Notificações]
        G[Serviço de Fraude]
        H[Serviço de Analytics]
        I[Serviço de Contabilidade]
        J[Serviço de Webhooks]
    end
    
    A --> E
    B --> E
    C --> E
    D --> E
    
    E --> F
    E --> G
    E --> H
    E --> I
    E --> J
    
    style E fill:#ff6b6b,stroke:#c92a2a,stroke-width:3px,color:#fff
    style A fill:#4dabf7,stroke:#1971c2,stroke-width:2px,color:#fff
    style B fill:#4dabf7,stroke:#1971c2,stroke-width:2px,color:#fff
    style C fill:#4dabf7,stroke:#1971c2,stroke-width:2px,color:#fff
    style D fill:#4dabf7,stroke:#1971c2,stroke-width:2px,color:#fff
    style F fill:#51cf66,stroke:#2f9e44,stroke-width:2px,color:#fff
    style G fill:#51cf66,stroke:#2f9e44,stroke-width:2px,color:#fff
    style H fill:#51cf66,stroke:#2f9e44,stroke-width:2px,color:#fff
    style I fill:#51cf66,stroke:#2f9e44,stroke-width:2px,color:#fff
    style J fill:#51cf66,stroke:#2f9e44,stroke-width:2px,color:#fff
```

---

## 🔄 Diagrama 2: Fluxo de Pagamento no Mercado Pago

```mermaid
sequenceDiagram
    participant U as Usuário
    participant API as API Gateway
    participant PS as Payment Service
    participant K as Kafka
    participant FS as Fraud Service
    participant NS as Notification Service
    participant WS as Webhook Service
    participant AS as Analytics Service
    participant DB as Database
    
    U->>API: POST /payments (criar pagamento)
    API->>PS: Processar pagamento
    PS->>DB: Salvar pagamento (status: pending)
    PS->>K: Publicar "PaymentCreated"
    
    Note over K: Event Bus distribui para consumidores
    
    par Processamento Paralelo
        K->>FS: Consumir "PaymentCreated"
        FS->>FS: Analisar risco de fraude
        FS->>K: Publicar "FraudCheckCompleted"
        
        K->>AS: Consumir "PaymentCreated"
        AS->>AS: Registrar métrica
    end
    
    K->>PS: Consumir "FraudCheckCompleted"
    PS->>PS: Processar com gateway (cartão/PIX)
    PS->>DB: Atualizar status (approved/rejected)
    PS->>K: Publicar "PaymentApproved" ou "PaymentRejected"
    
    par Notificações
        K->>NS: Consumir evento
        NS->>U: Enviar email/SMS/push
        
        K->>WS: Consumir evento
        WS->>WS: Notificar merchant via webhook
        
        K->>AS: Consumir evento
        AS->>AS: Atualizar dashboard
    end
    
    API-->>U: Resposta (payment_id, status)
```

---

## 💳 Caso de Uso: Pagamento PIX no Mercado Pago

### Cenário
Um usuário faz um pagamento de **R$ 150,00** via PIX para um e-commerce.

### Eventos Gerados

```mermaid
graph LR
    A["1. PaymentCreated"] --> B["2. FraudCheckStarted"]
    B --> C["3. FraudCheckCompleted"]
    C --> D["4. PixPaymentInitiated"]
    D --> E["5. PixPaymentApproved"]
    E --> F["6. NotificationSent"]
    E --> G["7. WebhookDispatched"]
    E --> H["8. AnalyticsRecorded"]
    
    style A fill:#ffd43b,stroke:#f59f00,stroke-width:2px
    style E fill:#51cf66,stroke:#2f9e44,stroke-width:3px,color:#fff
    style F fill:#74c0fc,stroke:#1971c2,stroke-width:2px
    style G fill:#74c0fc,stroke:#1971c2,stroke-width:2px
    style H fill:#74c0fc,stroke:#1971c2,stroke-width:2px
```

---

## 📋 Detalhamento dos Eventos

### 1️⃣ PaymentCreated

```json
{
  "eventId": "evt_abc123",
  "eventType": "PaymentCreated",
  "timestamp": "2026-02-10T21:30:00Z",
  "version": "1.0",
  "data": {
    "paymentId": "pay_xyz789",
    "amount": 150.00,
    "currency": "BRL",
    "paymentMethod": "pix",
    "customerId": "cust_456",
    "merchantId": "merch_789",
    "description": "Compra na Loja XYZ",
    "metadata": {
      "orderId": "order_999",
      "ipAddress": "192.168.1.1"
    }
  }
}
```

**Consumidores:**
- ✅ Fraud Service (análise de risco)
- ✅ Analytics Service (métricas em tempo real)
- ✅ Notification Service (notificar usuário que pagamento foi criado)

---

### 2️⃣ FraudCheckStarted

```json
{
  "eventId": "evt_fraud001",
  "eventType": "FraudCheckStarted",
  "timestamp": "2026-02-10T21:30:01Z",
  "correlationId": "pay_xyz789",
  "data": {
    "paymentId": "pay_xyz789",
    "riskScore": null,
    "status": "analyzing"
  }
}
```

---

### 3️⃣ FraudCheckCompleted

```json
{
  "eventId": "evt_fraud002",
  "eventType": "FraudCheckCompleted",
  "timestamp": "2026-02-10T21:30:03Z",
  "correlationId": "pay_xyz789",
  "data": {
    "paymentId": "pay_xyz789",
    "riskScore": 0.15,
    "riskLevel": "low",
    "approved": true,
    "reasons": [
      "Cliente com histórico positivo",
      "IP conhecido",
      "Valor dentro do padrão"
    ]
  }
}
```

**Consumidores:**
- ✅ Payment Service (continuar processamento)

---

### 4️⃣ PixPaymentInitiated

```json
{
  "eventId": "evt_pix001",
  "eventType": "PixPaymentInitiated",
  "timestamp": "2026-02-10T21:30:04Z",
  "correlationId": "pay_xyz789",
  "data": {
    "paymentId": "pay_xyz789",
    "pixKey": "chave-pix-merchant",
    "qrCode": "00020126580014br.gov.bcb.pix...",
    "expiresAt": "2026-02-10T21:40:00Z"
  }
}
```

---

### 5️⃣ PixPaymentApproved

```json
{
  "eventId": "evt_pix002",
  "eventType": "PixPaymentApproved",
  "timestamp": "2026-02-10T21:30:10Z",
  "correlationId": "pay_xyz789",
  "data": {
    "paymentId": "pay_xyz789",
    "amount": 150.00,
    "transactionId": "txn_pix_abc",
    "approvedAt": "2026-02-10T21:30:10Z",
    "fee": 2.50,
    "netAmount": 147.50
  }
}
```

**Consumidores:**
- ✅ Notification Service (notificar usuário e merchant)
- ✅ Webhook Service (chamar webhook do merchant)
- ✅ Analytics Service (atualizar métricas)
- ✅ Accounting Service (registrar transação contábil)

---

### 6️⃣ NotificationSent

```json
{
  "eventId": "evt_notif001",
  "eventType": "NotificationSent",
  "timestamp": "2026-02-10T21:30:11Z",
  "correlationId": "pay_xyz789",
  "data": {
    "paymentId": "pay_xyz789",
    "channels": ["email", "sms", "push"],
    "recipients": {
      "customer": "customer@email.com",
      "merchant": "merchant@email.com"
    },
    "status": "sent"
  }
}
```

---

### 7️⃣ WebhookDispatched

```json
{
  "eventId": "evt_webhook001",
  "eventType": "WebhookDispatched",
  "timestamp": "2026-02-10T21:30:12Z",
  "correlationId": "pay_xyz789",
  "data": {
    "paymentId": "pay_xyz789",
    "webhookUrl": "https://loja-xyz.com/webhooks/mercadopago",
    "attempts": 1,
    "status": "success",
    "responseCode": 200
  }
}
```

---

### 8️⃣ AnalyticsRecorded

```json
{
  "eventId": "evt_analytics001",
  "eventType": "AnalyticsRecorded",
  "timestamp": "2026-02-10T21:30:13Z",
  "correlationId": "pay_xyz789",
  "data": {
    "paymentId": "pay_xyz789",
    "metrics": {
      "processingTime": "10s",
      "fraudCheckTime": "2s",
      "paymentMethod": "pix",
      "amount": 150.00,
      "success": true
    }
  }
}
```

---

## 🏗️ Diagrama 3: Arquitetura de Microsserviços do Mercado Pago

```mermaid
graph TB
    subgraph "Frontend Layer"
        WEB[Web App]
        MOBILE[Mobile App]
        SDK[SDK Integração]
    end
    
    subgraph "API Gateway Layer"
        GW[API Gateway<br/>Rate Limiting, Auth, Routing]
    end
    
    subgraph "Core Services"
        PS[Payment Service]
        TS[Transaction Service]
        US[User Service]
        MS[Merchant Service]
    end
    
    subgraph "Event Bus"
        KAFKA[Apache Kafka<br/>Event Streaming Platform]
    end
    
    subgraph "Processing Services"
        FS[Fraud Detection<br/>ML-based]
        NS[Notification Service<br/>Email/SMS/Push]
        WS[Webhook Service<br/>Retry Logic]
        AS[Analytics Service<br/>Real-time Metrics]
        CS[Accounting Service<br/>Ledger]
    end
    
    subgraph "Payment Gateways"
        PIX[PIX Gateway]
        CARD[Card Gateway]
        BOLETO[Boleto Gateway]
    end
    
    subgraph "Data Layer"
        PSQL[(PostgreSQL<br/>Transactional)]
        MONGO[(MongoDB<br/>Events)]
        REDIS[(Redis<br/>Cache)]
        ES[(Elasticsearch<br/>Search)]
    end
    
    WEB --> GW
    MOBILE --> GW
    SDK --> GW
    
    GW --> PS
    GW --> TS
    GW --> US
    GW --> MS
    
    PS --> KAFKA
    TS --> KAFKA
    US --> KAFKA
    MS --> KAFKA
    
    KAFKA --> FS
    KAFKA --> NS
    KAFKA --> WS
    KAFKA --> AS
    KAFKA --> CS
    
    PS --> PIX
    PS --> CARD
    PS --> BOLETO
    
    PS --> PSQL
    PS --> REDIS
    FS --> MONGO
    AS --> ES
    
    style KAFKA fill:#ff6b6b,stroke:#c92a2a,stroke-width:3px,color:#fff
    style GW fill:#845ef7,stroke:#5f3dc4,stroke-width:2px,color:#fff
    style PS fill:#4dabf7,stroke:#1971c2,stroke-width:2px,color:#fff
    style FS fill:#ffd43b,stroke:#f59f00,stroke-width:2px
    style NS fill:#51cf66,stroke:#2f9e44,stroke-width:2px,color:#fff
```

---

## ⚡ Benefícios da EDA no Mercado Pago

### 1. **Escalabilidade Massiva**
- Processa **milhões de transações por dia**
- Kafka pode lidar com **milhões de eventos por segundo**
- Cada serviço escala independentemente

### 2. **Resiliência**
- Se o Notification Service cai, pagamentos continuam sendo processados
- Eventos ficam na fila até consumidores voltarem
- Retry automático para falhas temporárias

### 3. **Desacoplamento**
- Payment Service não precisa conhecer todos os consumidores
- Fácil adicionar novos serviços (ex: novo sistema de cashback)
- Mudanças em um serviço não afetam outros

### 4. **Auditoria Completa**
- Todos os eventos ficam registrados no Kafka
- Possível reconstruir estado de qualquer pagamento
- Compliance e debugging facilitados

### 5. **Processamento Assíncrono**
- Usuário recebe resposta rápida (payment_id)
- Processamento pesado acontece em background
- Melhor experiência do usuário

---

## 🔍 Comparação: Com vs Sem EDA

### ❌ Sem EDA (Arquitetura Tradicional)

```mermaid
sequenceDiagram
    participant U as Usuário
    participant PS as Payment Service
    participant FS as Fraud Service
    participant NS as Notification Service
    participant WS as Webhook Service
    participant AS as Analytics Service
    
    U->>PS: Criar pagamento
    PS->>FS: Verificar fraude (HTTP)
    Note over PS,FS: Se FS estiver fora, pagamento falha!
    FS-->>PS: OK
    PS->>NS: Enviar notificação (HTTP)
    Note over PS,NS: Se NS estiver lento, usuário espera!
    NS-->>PS: OK
    PS->>WS: Disparar webhook (HTTP)
    WS-->>PS: OK
    PS->>AS: Registrar analytics (HTTP)
    AS-->>PS: OK
    PS-->>U: Resposta (após 5-10 segundos!)
```

**Problemas:**
- ⏱️ Latência alta (espera todas as chamadas)
- 💥 Falha em cascata (se um serviço cai, tudo falha)
- 🔗 Acoplamento forte
- 📈 Difícil de escalar

---

### ✅ Com EDA (Event-Driven)

```mermaid
sequenceDiagram
    participant U as Usuário
    participant PS as Payment Service
    participant K as Kafka
    participant FS as Fraud Service
    participant NS as Notification Service
    participant WS as Webhook Service
    participant AS as Analytics Service
    
    U->>PS: Criar pagamento
    PS->>K: Publicar "PaymentCreated"
    PS-->>U: Resposta imediata (200ms)
    
    Note over K: Processamento assíncrono
    
    par Processamento Paralelo
        K->>FS: Evento
        K->>NS: Evento
        K->>WS: Evento
        K->>AS: Evento
    end
```

**Vantagens:**
- ⚡ Resposta rápida ao usuário (200-500ms)
- 🛡️ Resiliência (falhas isoladas)
- 🔓 Desacoplamento total
- 📊 Escalabilidade horizontal

---

## 🎯 Padrões de Eventos no Mercado Pago

### Event Sourcing
Todos os eventos são armazenados como **fonte da verdade**:

```
PaymentCreated → FraudCheckCompleted → PixPaymentApproved
```

Estado atual = soma de todos os eventos

### CQRS (Command Query Responsibility Segregation)
- **Commands**: Criar pagamento, aprovar pagamento
- **Queries**: Consultar histórico, buscar transações
- Modelos de escrita e leitura separados

### Saga Pattern
Para transações distribuídas (ex: pagamento + estorno):

```mermaid
graph LR
    A[Payment] --> B[Fraud Check]
    B --> C[Process Payment]
    C --> D[Send Notification]
    D --> E[Update Analytics]
    
    E -.Falha.-> F[Compensating Transaction]
    F --> G[Refund Payment]
    G --> H[Notify Failure]
```

---

## 📊 Métricas em Tempo Real

Com EDA, o Mercado Pago consegue:

- **Taxa de aprovação**: 95.3%
- **Tempo médio de processamento**: 2.5s
- **Eventos processados/dia**: 50M+
- **Uptime**: 99.99%
- **Latência P95**: < 500ms

---

## 🚀 Tecnologias Utilizadas

| Componente | Tecnologia |
|------------|------------|
| Event Bus | Apache Kafka |
| API Gateway | Kong / AWS API Gateway |
| Cache | Redis |
| Database | PostgreSQL + MongoDB |
| Search | Elasticsearch |
| Monitoring | Prometheus + Grafana |
| Tracing | Jaeger / OpenTelemetry |
| Container Orchestration | Kubernetes |

---

## 💡 Lições Aprendidas

> [!IMPORTANT]
> **Idempotência é Crítica**
> 
> Eventos podem ser processados mais de uma vez. Todos os consumidores devem ser idempotentes.

> [!WARNING]
> **Consistência Eventual**
> 
> Dados podem não estar sincronizados imediatamente. Design deve considerar isso.

> [!TIP]
> **Dead Letter Queue**
> 
> Sempre configure DLQ para eventos que falharam após múltiplas tentativas.

---

---

## 🔔 Webhook Service - Detalhamento Completo

### O que é o Webhook Service?

O **Webhook Service** é um microsserviço responsável por **notificar sistemas externos** (merchants/parceiros) sobre eventos que acontecem no Mercado Pago. É uma comunicação **server-to-server** assíncrona.

### 👥 Quem Responde?

```mermaid
graph LR
    A[Mercado Pago<br/>Webhook Service] -->|HTTP POST| B[Sistema do Merchant<br/>E-commerce/App]
    B -->|HTTP 200 OK| A
    
    style A fill:#4dabf7,stroke:#1971c2,stroke-width:2px,color:#fff
    style B fill:#51cf66,stroke:#2f9e44,stroke-width:2px,color:#fff
```

**Quem envia:** Mercado Pago (Webhook Service)  
**Quem recebe:** Sistema do merchant (loja online, app, ERP)

O merchant deve:
1. Configurar uma URL de webhook no painel do Mercado Pago
2. Implementar um endpoint que recebe POST requests
3. Responder com HTTP 200 para confirmar recebimento

---

### ⏰ Quando o Webhook Responde?

O Webhook Service é **acionado por eventos**. Ele consome eventos do Kafka e dispara webhooks:

```mermaid
sequenceDiagram
    participant PS as Payment Service
    participant K as Kafka
    participant WS as Webhook Service
    participant DB as Webhook DB
    participant M as Merchant System
    
    PS->>K: Publicar "PaymentApproved"
    K->>WS: Consumir evento
    WS->>DB: Buscar webhooks configurados
    DB-->>WS: URL: https://loja.com/webhook
    WS->>WS: Preparar payload
    WS->>M: POST /webhook (payload)
    
    alt Sucesso (200 OK)
        M-->>WS: HTTP 200 OK
        WS->>DB: Marcar como enviado
    else Falha (timeout/erro)
        M-->>WS: HTTP 500 / Timeout
        WS->>DB: Agendar retry
    end
```

### 📋 Eventos que Disparam Webhooks

| Evento | Quando Dispara |
|--------|----------------|
| `payment.created` | Pagamento criado |
| `payment.approved` | Pagamento aprovado ✅ |
| `payment.rejected` | Pagamento rejeitado ❌ |
| `payment.refunded` | Estorno realizado |
| `payment.cancelled` | Pagamento cancelado |
| `payment.pending` | Aguardando confirmação |
| `chargeback.created` | Chargeback iniciado |

---

### 🏗️ Arquitetura do Webhook Service

```mermaid
graph TB
    subgraph "Event Bus"
        K[Kafka Topics]
    end
    
    subgraph "Webhook Service"
        C[Event Consumer]
        P[Payload Builder]
        D[Dispatcher]
        R[Retry Manager]
        S[Security Module]
    end
    
    subgraph "Storage"
        DB[(PostgreSQL<br/>Webhook Config)]
        QUEUE[(Redis Queue<br/>Retry Queue)]
        LOG[(MongoDB<br/>Webhook Logs)]
    end
    
    subgraph "External"
        M1[Merchant 1]
        M2[Merchant 2]
        M3[Merchant 3]
    end
    
    K --> C
    C --> P
    P --> D
    D --> S
    S --> M1
    S --> M2
    S --> M3
    
    D --> DB
    D --> LOG
    D -.Falha.-> R
    R --> QUEUE
    QUEUE -.Retry.-> D
    
    style K fill:#ff6b6b,stroke:#c92a2a,stroke-width:2px,color:#fff
    style D fill:#4dabf7,stroke:#1971c2,stroke-width:3px,color:#fff
    style R fill:#ffd43b,stroke:#f59f00,stroke-width:2px
```

---

### 🔄 Mecanismo de Retry (Tentativas)

Se o merchant não responder com HTTP 200, o Webhook Service **tenta novamente**:

```mermaid
graph LR
    A[Tentativa 1<br/>Imediato] -.Falha.-> B[Tentativa 2<br/>+1 min]
    B -.Falha.-> C[Tentativa 3<br/>+5 min]
    C -.Falha.-> D[Tentativa 4<br/>+15 min]
    D -.Falha.-> E[Tentativa 5<br/>+1 hora]
    E -.Falha.-> F[Tentativa 6<br/>+6 horas]
    F -.Falha.-> G[DEAD LETTER<br/>Alerta equipe]
    
    style A fill:#51cf66,stroke:#2f9e44,stroke-width:2px,color:#fff
    style G fill:#ff6b6b,stroke:#c92a2a,stroke-width:2px,color:#fff
```

**Estratégia de Backoff Exponencial:**
- Tentativa 1: Imediato
- Tentativa 2: 1 minuto depois
- Tentativa 3: 5 minutos depois
- Tentativa 4: 15 minutos depois
- Tentativa 5: 1 hora depois
- Tentativa 6: 6 horas depois
- **Após 6 falhas:** Evento vai para Dead Letter Queue e equipe é alertada

---

### 📦 Payload do Webhook

Exemplo de payload enviado ao merchant:

```json
{
  "id": "webhook_abc123",
  "live_mode": true,
  "type": "payment",
  "date_created": "2026-02-10T21:30:10Z",
  "application_id": "app_789",
  "user_id": "merch_456",
  "version": 1,
  "api_version": "v1",
  "action": "payment.approved",
  "data": {
    "id": "pay_xyz789"
  }
}
```

> [!IMPORTANT]
> **O webhook NÃO envia todos os dados do pagamento por segurança.**
> 
> Ele envia apenas o `payment_id`. O merchant deve fazer uma requisição GET à API do Mercado Pago para buscar os detalhes completos.

---

### 🔐 Segurança do Webhook

#### 1. **Assinatura HMAC**

Cada webhook inclui um header `X-Signature` para validação:

```http
POST /webhook HTTP/1.1
Host: loja.com
Content-Type: application/json
X-Signature: sha256=a3f5b2c1d4e5f6a7b8c9d0e1f2a3b4c5
X-Request-Id: req_abc123

{payload}
```

**Como validar (código do merchant):**

```python
import hmac
import hashlib

def validate_webhook(payload, signature, secret):
    expected = hmac.new(
        secret.encode(),
        payload.encode(),
        hashlib.sha256
    ).hexdigest()
    
    return hmac.compare_digest(expected, signature)

# Uso
secret = "seu_webhook_secret"
is_valid = validate_webhook(request.body, request.headers['X-Signature'], secret)
```

#### 2. **IP Whitelist**

Mercado Pago publica IPs oficiais que o merchant pode whitelist:
- `209.225.49.0/24`
- `216.33.197.0/24`

#### 3. **HTTPS Obrigatório**

Webhooks só são enviados para URLs HTTPS (SSL/TLS).

---

### 🔍 Fluxo Completo: Do Evento ao Webhook

```mermaid
sequenceDiagram
    participant U as Usuário
    participant PS as Payment Service
    participant K as Kafka
    participant WS as Webhook Service
    participant DB as Database
    participant M as Merchant
    participant API as Mercado Pago API
    
    U->>PS: Pagar R$ 150 via PIX
    PS->>K: Publicar "PaymentApproved"
    
    Note over K,WS: Webhook Service consome evento
    
    K->>WS: Evento "PaymentApproved"
    WS->>DB: Buscar webhooks do merchant
    DB-->>WS: URL configurada
    
    WS->>WS: Gerar assinatura HMAC
    WS->>M: POST /webhook (payload + signature)
    
    alt Merchant responde OK
        M-->>WS: HTTP 200 OK
        WS->>DB: Log: webhook enviado com sucesso
        
        Note over M,API: Merchant busca detalhes
        M->>API: GET /v1/payments/pay_xyz789
        API-->>M: Dados completos do pagamento
        M->>M: Processar pedido (enviar produto)
    else Merchant falha
        M-->>WS: HTTP 500 / Timeout
        WS->>DB: Log: falha, agendar retry
        WS->>WS: Aguardar backoff
        WS->>M: POST /webhook (retry)
    end
```

---

### 📊 Monitoramento e Métricas

O Webhook Service monitora:

| Métrica | Descrição | Alerta |
|---------|-----------|--------|
| **Success Rate** | % de webhooks entregues com sucesso | < 95% |
| **Latency P95** | Tempo de resposta do merchant | > 5s |
| **Retry Rate** | % de webhooks que precisaram retry | > 20% |
| **Dead Letter Count** | Webhooks que falharam após 6 tentativas | > 10/hora |
| **Throughput** | Webhooks enviados por segundo | - |

**Dashboard em tempo real:**
```
✅ Success Rate: 98.5%
⏱️ Latency P95: 1.2s
🔄 Retry Rate: 8.3%
💀 Dead Letters: 3/hour
📊 Throughput: 1,200 webhooks/s
```

---

### 🛠️ Implementação do Merchant (Exemplo)

**Endpoint do Merchant (Node.js/Express):**

```javascript
const express = require('express');
const crypto = require('crypto');
const axios = require('axios');

const app = express();
app.use(express.json());

const WEBHOOK_SECRET = process.env.MERCADOPAGO_WEBHOOK_SECRET;
const MP_ACCESS_TOKEN = process.env.MERCADOPAGO_ACCESS_TOKEN;

app.post('/webhook/mercadopago', async (req, res) => {
  try {
    // 1. Validar assinatura
    const signature = req.headers['x-signature'];
    const payload = JSON.stringify(req.body);
    
    const expectedSignature = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(payload)
      .digest('hex');
    
    if (signature !== `sha256=${expectedSignature}`) {
      return res.status(401).json({ error: 'Invalid signature' });
    }
    
    // 2. Responder imediatamente (importante!)
    res.status(200).json({ received: true });
    
    // 3. Processar em background
    const { type, action, data } = req.body;
    
    if (action === 'payment.approved') {
      // Buscar detalhes completos do pagamento
      const response = await axios.get(
        `https://api.mercadopago.com/v1/payments/${data.id}`,
        {
          headers: {
            'Authorization': `Bearer ${MP_ACCESS_TOKEN}`
          }
        }
      );
      
      const payment = response.data;
      
      // Processar pedido
      await processOrder(payment);
      
      console.log(`✅ Pagamento ${payment.id} processado com sucesso`);
    }
    
  } catch (error) {
    console.error('❌ Erro ao processar webhook:', error);
    // Não retornar erro para não causar retry desnecessário
    res.status(200).json({ received: true });
  }
});

async function processOrder(payment) {
  // Lógica do merchant: liberar produto, enviar email, etc.
  const orderId = payment.external_reference;
  await updateOrderStatus(orderId, 'paid');
  await sendConfirmationEmail(payment.payer.email);
}

app.listen(3000, () => {
  console.log('🚀 Webhook endpoint rodando na porta 3000');
});
```

---

### ⚡ Best Practices para Merchants

> [!TIP]
> **Responda Rápido (< 2s)**
> 
> Sempre retorne HTTP 200 imediatamente. Processe a lógica de negócio em background.

> [!WARNING]
> **Idempotência é Obrigatória**
> 
> O mesmo webhook pode chegar mais de uma vez. Use `webhook.id` ou `payment.id` para evitar processamento duplicado.

> [!CAUTION]
> **Nunca Confie Apenas no Webhook**
> 
> Sempre busque os dados completos via API. Webhooks podem ser falsificados se não validar a assinatura.

**Checklist de Implementação:**
- ✅ Validar assinatura HMAC
- ✅ Responder HTTP 200 em < 2s
- ✅ Processar em background/async
- ✅ Implementar idempotência
- ✅ Buscar dados completos via API
- ✅ Usar HTTPS
- ✅ Logar todos os webhooks recebidos
- ✅ Monitorar taxa de falhas

---

### 🔄 Alternativa: Polling vs Webhooks

| Aspecto | Webhooks | Polling |
|---------|----------|---------|
| **Latência** | Tempo real (segundos) | Depende do intervalo (minutos) |
| **Eficiência** | Alta (push) | Baixa (pull constante) |
| **Complexidade** | Média (requer endpoint) | Baixa (apenas GET) |
| **Confiabilidade** | Retry automático | Merchant controla |
| **Uso de API** | Baixo | Alto (muitas requisições) |

**Recomendação:** Use webhooks para notificações em tempo real + polling como fallback.

---

### 📈 Escalabilidade do Webhook Service

Para processar **milhões de webhooks por dia**, o Mercado Pago usa:

1. **Particionamento por Merchant**
   - Cada merchant tem sua própria fila no Kafka
   - Evita que um merchant lento afete outros

2. **Rate Limiting**
   - Máximo de 1000 webhooks/segundo por merchant
   - Protege contra sobrecarga

3. **Circuit Breaker**
   - Se merchant está fora por muito tempo, para de tentar temporariamente
   - Evita desperdício de recursos

4. **Horizontal Scaling**
   - Múltiplas instâncias do Webhook Service
   - Auto-scaling baseado em carga

---

## 🎓 Conclusão

A **Arquitetura Orientada a Eventos** permite que o Mercado Pago:
- Processe milhões de pagamentos diariamente
- Mantenha alta disponibilidade (99.99%)
- Escale horizontalmente conforme demanda
- Adicione novos recursos sem impactar serviços existentes
- Mantenha auditoria completa de todas as transações

O **Webhook Service** é peça fundamental para:
- Notificar merchants em tempo real
- Garantir entrega confiável com retry automático
- Manter segurança com assinaturas HMAC
- Escalar para milhões de notificações diárias

Este é o padrão utilizado por **Netflix, Uber, Amazon** e outras empresas de escala global.
