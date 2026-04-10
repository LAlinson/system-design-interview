# System Design: Notification System

## 1. Introdução e Contexto

### O que é um Notification System?

Um **Notification System** (sistema de notificações) é responsável por enviar mensagens aos usuários através de múltiplos canais (push, email, SMS, in-app) para mantê-los engajados e informados sobre eventos importantes.

### Casos de Uso Reais

- **Engagement**: Lembrar usuários de voltar ao app
- **Transações**: Confirmar compras, pagamentos
- **Social**: Novos seguidores, likes, comentários
- **Alertas**: Segurança, fraude, problemas
- **Marketing**: Promoções, novidades, campanhas
- **Operacional**: Status de pedidos, atualizações

### Exemplos de Empresas

- **Uber**: Notificações de motorista chegando, viagem iniciada
- **Amazon**: Confirmação de pedido, status de entrega
- **Facebook**: Interações sociais, eventos
- **Gmail**: Novos emails importantes
- **Slack**: Menções, mensagens diretas

---

## 2. Requisitos Funcionais e Não-Funcionais

### Requisitos Funcionais

1. **Multi-Channel Delivery**
   - Push notifications (mobile/web)
   - Email
   - SMS
   - In-app notifications
   - WhatsApp (via API)

2. **Priorização**
   - Notificações críticas (alta prioridade)
   - Notificações normais
   - Notificações de baixa prioridade

3. **Personalização**
   - Templates dinâmicos
   - Localização (i18n)
   - Preferências do usuário

4. **Scheduling**
   - Envio imediato
   - Agendamento futuro
   - Envio em horários otimizados

5. **User Preferences**
   - Opt-in/opt-out por canal
   - Opt-out por tipo de notificação
   - Quiet hours (não perturbe)

6. **Analytics**
   - Taxa de entrega
   - Taxa de abertura (open rate)
   - Taxa de clique (CTR)
   - Conversões

7. **Retry Logic**
   - Retry automático em caso de falha
   - Exponential backoff
   - Dead letter queue

### Requisitos Não-Funcionais

1. **Alta Disponibilidade**: 99.99% uptime
2. **Baixa Latência**: Notificações críticas em < 1 segundo
3. **Escalabilidade**: Milhões de notificações por minuto
4. **Confiabilidade**: Garantia de entrega (at-least-once)
5. **Idempotência**: Evitar notificações duplicadas

### Estimativas de Escala

**Suposições:**
- 100 milhões de usuários ativos
- 10 notificações por usuário por dia
- 70% push, 20% email, 10% SMS
- Pico de 5x durante eventos

**Cálculos:**

**Throughput:**
```
100M usuários × 10 notificações/dia = 1 bilhão de notificações/dia
1B ÷ 86,400 segundos ≈ 11,500 notificações/segundo
Pico (5x): 57,500 notificações/segundo
```

**Por Canal:**
```
Push: 11,500 × 0.7 = 8,050/segundo
Email: 11,500 × 0.2 = 2,300/segundo
SMS: 11,500 × 0.1 = 1,150/segundo
```

**Armazenamento (30 dias):**
```
1B notificações/dia × 30 dias = 30 bilhões de registros
30B × 500 bytes = 15 TB
```

---

## 3. API Design

### REST API Endpoints

#### 1. Enviar Notificação

```http
POST /api/v1/notifications/send
Authorization: Bearer <token>
Content-Type: application/json

{
  "user_ids": ["user_123", "user_456"],
  "channels": ["push", "email"],
  "priority": "high",
  "template_id": "order_confirmed",
  "data": {
    "order_id": "ORD-789",
    "amount": "$99.99"
  },
  "schedule_at": "2026-02-11T15:00:00Z"  // opcional
}
```

**Resposta:**
```json
{
  "notification_id": "notif_abc123",
  "status": "queued",
  "estimated_delivery": "2026-02-11T13:40:05Z",
  "recipients": 2
}
```

#### 2. Enviar Notificação em Massa

```http
POST /api/v1/notifications/broadcast
Authorization: Bearer <token>

{
  "segment": "premium_users",  // ou "all_users"
  "channels": ["push"],
  "template_id": "flash_sale",
  "data": {
    "discount": "50%",
    "expires_at": "2026-02-12T00:00:00Z"
  }
}
```

#### 3. Obter Status de Notificação

```http
GET /api/v1/notifications/{notification_id}
Authorization: Bearer <token>
```

**Resposta:**
```json
{
  "notification_id": "notif_abc123",
  "status": "delivered",
  "sent_at": "2026-02-11T13:40:05Z",
  "delivered_at": "2026-02-11T13:40:06Z",
  "opened_at": "2026-02-11T13:45:00Z",
  "channels": {
    "push": {
      "status": "delivered",
      "provider": "FCM"
    },
    "email": {
      "status": "delivered",
      "provider": "SendGrid"
    }
  }
}
```

#### 4. Atualizar Preferências do Usuário

```http
PUT /api/v1/users/{user_id}/notification-preferences
Authorization: Bearer <token>

{
  "channels": {
    "push": true,
    "email": true,
    "sms": false
  },
  "categories": {
    "marketing": false,
    "transactional": true,
    "social": true
  },
  "quiet_hours": {
    "enabled": true,
    "start": "22:00",
    "end": "08:00",
    "timezone": "America/Sao_Paulo"
  }
}
```

---

## 4. Arquitetura de Alto Nível

```mermaid
flowchart TB
    subgraph Producers["Producers"]
        API[API Services]
        Events[Event Processors]
        Scheduled[Scheduled Jobs]
    end
    
    subgraph Gateway["Notification Gateway"]
        Validator[Validator]
        Enricher[Data Enricher]
        Router[Channel Router]
    end
    
    subgraph Queue["Message Queue"]
        Kafka[Kafka Topics]
        Priority[Priority Queues]
    end
    
    subgraph Workers["Notification Workers"]
        PushWorker[Push Worker]
        EmailWorker[Email Worker]
        SMSWorker[SMS Worker]
    end
    
    subgraph Providers["External Providers"]
        FCM[FCM/APNs]
        SendGrid[SendGrid]
        Twilio[Twilio]
    end
    
    subgraph Storage["Storage"]
        NotifDB[(PostgreSQL<br/>Notifications)]
        UserPrefDB[(Redis<br/>User Preferences)]
        TemplateDB[(PostgreSQL<br/>Templates)]
    end
    
    subgraph Analytics["Analytics"]
        Tracker[Event Tracker]
        AnalyticsDB[(ClickHouse<br/>Analytics)]
    end
    
    API & Events & Scheduled --> Validator
    Validator --> Enricher
    Enricher --> Router
    
    Router --> Kafka
    Kafka --> Priority
    
    Priority --> PushWorker & EmailWorker & SMSWorker
    
    PushWorker --> FCM
    EmailWorker --> SendGrid
    SMSWorker --> Twilio
    
    Enricher --> UserPrefDB
    Enricher --> TemplateDB
    
    Workers --> NotifDB
    Workers --> Tracker
    
    Tracker --> AnalyticsDB
```

### Componentes Principais

1. **Notification Gateway**: Valida, enriquece e roteia notificações
2. **Message Queue (Kafka)**: Desacopla produção de consumo
3. **Priority Queues**: Garante que notificações críticas são processadas primeiro
4. **Workers**: Processam notificações e enviam via providers
5. **External Providers**: FCM, SendGrid, Twilio
6. **Storage**: Armazena notificações, preferências, templates
7. **Analytics**: Rastreia métricas de entrega e engajamento

---

## 5. Fluxo Detalhado de Envio

```mermaid
sequenceDiagram
    participant API
    participant Gateway as Notification Gateway
    participant Kafka
    participant Worker as Push Worker
    participant FCM
    participant User
    participant Tracker as Analytics Tracker
    
    API->>Gateway: Send notification request
    
    Gateway->>Gateway: 1. Validate request
    Gateway->>Gateway: 2. Check user preferences
    
    alt User opted out
        Gateway-->>API: Notification skipped
    else User opted in
        Gateway->>Gateway: 3. Enrich with template
        Gateway->>Gateway: 4. Determine channels
        
        Gateway->>Kafka: Publish to topic
        Kafka-->>Gateway: ACK
        Gateway-->>API: Queued successfully
        
        Kafka->>Worker: Consume message
        
        Worker->>Worker: 5. Apply rate limiting
        Worker->>Worker: 6. Deduplicate
        
        Worker->>FCM: Send push notification
        FCM-->>Worker: Delivery status
        
        Worker->>Tracker: Log sent event
        
        FCM->>User: Deliver notification
        
        User->>Tracker: Notification opened
        Tracker->>Tracker: Update analytics
    end
```

---

## 6. Priority Queues

### Níveis de Prioridade

```python
class Priority(Enum):
    CRITICAL = 1   # Segurança, fraude, emergências
    HIGH = 2       # Transações, confirmações
    NORMAL = 3     # Social, updates
    LOW = 4        # Marketing, promoções
```

### Implementação com Kafka

**Tópicos Separados:**
```
notifications.critical
notifications.high
notifications.normal
notifications.low
```

**Workers com Priorização:**
```python
class NotificationWorker:
    def __init__(self):
        self.consumers = {
            'critical': KafkaConsumer('notifications.critical'),
            'high': KafkaConsumer('notifications.high'),
            'normal': KafkaConsumer('notifications.normal'),
            'low': KafkaConsumer('notifications.low')
        }
    
    def process(self):
        while True:
            # Processar em ordem de prioridade
            for priority in ['critical', 'high', 'normal', 'low']:
                messages = self.consumers[priority].poll(timeout_ms=100)
                
                if messages:
                    for message in messages:
                        self.send_notification(message)
                    break  # Voltar para critical
```

### Implementação com Redis

**Sorted Sets por Prioridade:**
```python
def enqueue_notification(notif_id, priority, timestamp):
    # Score = (priority × 10^10) + timestamp
    # Menor score = maior prioridade
    score = (priority.value * 10**10) + timestamp
    
    redis.zadd('notification_queue', {notif_id: score})

def dequeue_notification():
    # Pegar notificação com menor score (maior prioridade)
    result = redis.zpopmin('notification_queue', count=1)
    
    if result:
        notif_id, score = result[0]
        return notif_id
    return None
```

---

## 7. Template Management

### Template Structure

```json
{
  "template_id": "order_confirmed",
  "channels": {
    "push": {
      "title": "Pedido Confirmado! 🎉",
      "body": "Seu pedido {{order_id}} no valor de {{amount}} foi confirmado.",
      "icon": "https://cdn.example.com/icons/order.png",
      "click_action": "ORDER_DETAILS",
      "data": {
        "order_id": "{{order_id}}"
      }
    },
    "email": {
      "subject": "Pedido {{order_id}} Confirmado",
      "html_template": "order_confirmed.html",
      "text_template": "order_confirmed.txt"
    },
    "sms": {
      "message": "Seu pedido {{order_id}} foi confirmado. Total: {{amount}}"
    }
  },
  "locales": {
    "en": {...},
    "pt-BR": {...},
    "es": {...}
  }
}
```

### Template Rendering

```python
from jinja2 import Template

def render_template(template_str, data):
    template = Template(template_str)
    return template.render(**data)

# Uso
template = get_template('order_confirmed', channel='push', locale='pt-BR')
notification = render_template(template['body'], {
    'order_id': 'ORD-789',
    'amount': 'R$ 99,99'
})
# Output: "Seu pedido ORD-789 no valor de R$ 99,99 foi confirmado."
```

---

## 8. User Preferences

### Schema

```sql
CREATE TABLE user_notification_preferences (
    user_id BIGINT PRIMARY KEY,
    push_enabled BOOLEAN DEFAULT TRUE,
    email_enabled BOOLEAN DEFAULT TRUE,
    sms_enabled BOOLEAN DEFAULT FALSE,
    
    -- Por categoria
    marketing_enabled BOOLEAN DEFAULT TRUE,
    transactional_enabled BOOLEAN DEFAULT TRUE,
    social_enabled BOOLEAN DEFAULT TRUE,
    
    -- Quiet hours
    quiet_hours_enabled BOOLEAN DEFAULT FALSE,
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    timezone VARCHAR(50),
    
    -- Frequência
    max_notifications_per_day INT DEFAULT 50,
    
    updated_at TIMESTAMP DEFAULT NOW()
);
```

### Verificação de Preferências

```python
def should_send_notification(user_id, channel, category, scheduled_time):
    prefs = get_user_preferences(user_id)
    
    # 1. Verificar se canal está habilitado
    if not prefs.get(f'{channel}_enabled'):
        return False, "Channel disabled"
    
    # 2. Verificar se categoria está habilitada
    if not prefs.get(f'{category}_enabled'):
        return False, "Category disabled"
    
    # 3. Verificar quiet hours
    if prefs.get('quiet_hours_enabled'):
        user_time = scheduled_time.astimezone(prefs['timezone'])
        if is_in_quiet_hours(user_time, prefs):
            return False, "Quiet hours"
    
    # 4. Verificar limite diário
    today_count = get_notification_count_today(user_id)
    if today_count >= prefs.get('max_notifications_per_day'):
        return False, "Daily limit exceeded"
    
    return True, None

def is_in_quiet_hours(time, prefs):
    start = prefs['quiet_hours_start']
    end = prefs['quiet_hours_end']
    current = time.time()
    
    if start < end:
        return start <= current <= end
    else:  # Atravessa meia-noite
        return current >= start or current <= end
```

---

## 9. Deduplication

### Problema

Evitar enviar a mesma notificação múltiplas vezes (ex: retry após falha).

### Solução: Idempotency Keys

```python
import hashlib

def generate_idempotency_key(user_id, template_id, data):
    # Criar hash único baseado no conteúdo
    content = f"{user_id}:{template_id}:{json.dumps(data, sort_keys=True)}"
    return hashlib.sha256(content.encode()).hexdigest()

def send_notification_idempotent(user_id, template_id, data):
    idempotency_key = generate_idempotency_key(user_id, template_id, data)
    
    # Verificar se já foi enviada
    if redis.exists(f"notif:sent:{idempotency_key}"):
        return {"status": "duplicate", "message": "Already sent"}
    
    # Enviar notificação
    result = send_notification(user_id, template_id, data)
    
    # Marcar como enviada (TTL 24 horas)
    redis.setex(f"notif:sent:{idempotency_key}", 86400, "1")
    
    return result
```

---

## 10. Retry Logic

### Estratégia de Retry

```python
import time
from functools import wraps

def retry_with_exponential_backoff(max_retries=3, base_delay=1):
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(max_retries):
                try:
                    return func(*args, **kwargs)
                except Exception as e:
                    if attempt == max_retries - 1:
                        # Última tentativa falhou, enviar para DLQ
                        send_to_dead_letter_queue(args, kwargs, e)
                        raise
                    
                    # Calcular delay exponencial
                    delay = base_delay * (2 ** attempt)
                    time.sleep(delay)
            
        return wrapper
    return decorator

@retry_with_exponential_backoff(max_retries=3, base_delay=2)
def send_push_notification(user_id, payload):
    response = fcm_client.send(user_id, payload)
    
    if not response.success:
        raise NotificationError(f"Failed to send: {response.error}")
    
    return response
```

### Dead Letter Queue (DLQ)

```python
def send_to_dead_letter_queue(notification):
    kafka.send('notifications.dlq', notification)
    
    # Alertar equipe
    alert_team(f"Notification failed after retries: {notification['id']}")

# Background job para processar DLQ
def process_dlq():
    while True:
        messages = kafka.consume('notifications.dlq', timeout=10)
        
        for msg in messages:
            # Tentar novamente ou investigar
            investigate_failure(msg)
```

---

## 11. Push Notifications

### FCM (Firebase Cloud Messaging)

**Envio:**
```python
from firebase_admin import messaging

def send_fcm_notification(device_token, title, body, data):
    message = messaging.Message(
        notification=messaging.Notification(
            title=title,
            body=body,
            image='https://cdn.example.com/image.png'
        ),
        data=data,
        token=device_token,
        android=messaging.AndroidConfig(
            priority='high',
            notification=messaging.AndroidNotification(
                sound='default',
                color='#FF0000'
            )
        ),
        apns=messaging.APNSConfig(
            payload=messaging.APNSPayload(
                aps=messaging.Aps(
                    sound='default',
                    badge=1
                )
            )
        )
    )
    
    response = messaging.send(message)
    return response
```

### Web Push (Service Workers)

```javascript
// Service Worker
self.addEventListener('push', event => {
  const data = event.data.json();
  
  const options = {
    body: data.body,
    icon: data.icon,
    badge: '/badge.png',
    data: {
      url: data.click_action
    }
  };
  
  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow(event.notification.data.url)
  );
});
```

---

## 12. Email Notifications

### SendGrid Integration

```python
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

def send_email_notification(to_email, template_id, data):
    message = Mail(
        from_email='noreply@example.com',
        to_emails=to_email
    )
    
    message.template_id = template_id
    message.dynamic_template_data = data
    
    try:
        sg = SendGridAPIClient(os.environ.get('SENDGRID_API_KEY'))
        response = sg.send(message)
        
        return {
            'status': 'sent',
            'status_code': response.status_code
        }
    except Exception as e:
        logger.error(f"Email send failed: {e}")
        raise
```

### Email Template (HTML)

```html
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; }
        .container { max-width: 600px; margin: 0 auto; }
        .button { 
            background-color: #007bff; 
            color: white; 
            padding: 10px 20px; 
            text-decoration: none; 
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>Pedido Confirmado!</h1>
        <p>Olá {{user_name}},</p>
        <p>Seu pedido <strong>{{order_id}}</strong> foi confirmado.</p>
        <p>Total: <strong>{{amount}}</strong></p>
        <a href="{{order_url}}" class="button">Ver Detalhes</a>
    </div>
</body>
</html>
```

---

## 13. SMS Notifications

### Twilio Integration

```python
from twilio.rest import Client

def send_sms_notification(phone_number, message):
    client = Client(
        os.environ.get('TWILIO_ACCOUNT_SID'),
        os.environ.get('TWILIO_AUTH_TOKEN')
    )
    
    try:
        message = client.messages.create(
            body=message,
            from_=os.environ.get('TWILIO_PHONE_NUMBER'),
            to=phone_number
        )
        
        return {
            'status': 'sent',
            'sid': message.sid
        }
    except Exception as e:
        logger.error(f"SMS send failed: {e}")
        raise
```

### Cost Optimization

```python
def should_send_sms(user_id, priority):
    # SMS é caro, enviar apenas para notificações importantes
    if priority in [Priority.CRITICAL, Priority.HIGH]:
        return True
    
    # Verificar se usuário tem saldo de SMS
    sms_quota = get_user_sms_quota(user_id)
    if sms_quota > 0:
        decrement_sms_quota(user_id)
        return True
    
    return False
```

---

## 14. Rate Limiting por Canal

### Limites por Provider

```python
PROVIDER_LIMITS = {
    'fcm': {
        'requests_per_second': 1000,
        'burst': 2000
    },
    'sendgrid': {
        'requests_per_second': 100,
        'daily_limit': 100000
    },
    'twilio': {
        'requests_per_second': 10,
        'cost_per_sms': 0.05
    }
}

class ProviderRateLimiter:
    def __init__(self, provider):
        self.provider = provider
        self.limits = PROVIDER_LIMITS[provider]
        self.limiter = TokenBucket(
            capacity=self.limits['burst'],
            refill_rate=self.limits['requests_per_second']
        )
    
    def can_send(self):
        return self.limiter.allow_request()
    
    def wait_if_needed(self):
        while not self.can_send():
            time.sleep(0.1)
```

---

## 15. Analytics e Tracking

### Eventos Rastreados

```python
class NotificationEvent(Enum):
    CREATED = 'created'
    QUEUED = 'queued'
    SENT = 'sent'
    DELIVERED = 'delivered'
    OPENED = 'opened'
    CLICKED = 'clicked'
    FAILED = 'failed'
    BOUNCED = 'bounced'

def track_event(notification_id, event, metadata=None):
    event_data = {
        'notification_id': notification_id,
        'event': event.value,
        'timestamp': datetime.now(),
        'metadata': metadata or {}
    }
    
    # Enviar para Kafka
    kafka.send('notification_events', event_data)
    
    # Atualizar contador em tempo real
    redis.hincrby(f"notif:{notification_id}:stats", event.value, 1)
```

### Métricas Calculadas

```python
def calculate_metrics(notification_id):
    stats = redis.hgetall(f"notif:{notification_id}:stats")
    
    sent = int(stats.get('sent', 0))
    delivered = int(stats.get('delivered', 0))
    opened = int(stats.get('opened', 0))
    clicked = int(stats.get('clicked', 0))
    
    return {
        'delivery_rate': (delivered / sent * 100) if sent > 0 else 0,
        'open_rate': (opened / delivered * 100) if delivered > 0 else 0,
        'click_rate': (clicked / opened * 100) if opened > 0 else 0,
        'ctr': (clicked / sent * 100) if sent > 0 else 0
    }
```

---

## 16. Escalabilidade

### Sharding de Workers

```python
# Particionar por user_id para garantir ordem
def get_partition(user_id, num_partitions=10):
    return hash(user_id) % num_partitions

# Kafka consumer com particionamento
consumer = KafkaConsumer(
    'notifications.high',
    group_id='notification-workers',
    enable_auto_commit=True,
    auto_offset_reset='earliest'
)

# Cada worker processa apenas suas partições
for message in consumer:
    user_id = message.value['user_id']
    partition = get_partition(user_id)
    
    if partition == MY_WORKER_ID:
        process_notification(message.value)
```

### Batch Processing

```python
def process_batch_notifications(notifications):
    # Agrupar por canal
    by_channel = defaultdict(list)
    for notif in notifications:
        by_channel[notif['channel']].append(notif)
    
    # Enviar em batch
    for channel, batch in by_channel.items():
        if channel == 'push':
            send_fcm_batch(batch)  # FCM suporta até 500 por batch
        elif channel == 'email':
            send_sendgrid_batch(batch)

def send_fcm_batch(notifications):
    messages = [
        messaging.Message(
            notification=messaging.Notification(
                title=n['title'],
                body=n['body']
            ),
            token=n['device_token']
        )
        for n in notifications
    ]
    
    response = messaging.send_all(messages)
    return response
```

---

## 17. Monitoramento

### Métricas Chave

```python
from prometheus_client import Counter, Histogram, Gauge

# Contadores
notifications_sent = Counter(
    'notifications_sent_total',
    'Total notifications sent',
    ['channel', 'priority', 'status']
)

# Latência
notification_latency = Histogram(
    'notification_processing_seconds',
    'Time to process notification',
    ['channel']
)

# Gauge
queue_size = Gauge(
    'notification_queue_size',
    'Current queue size',
    ['priority']
)

# Instrumentação
@notification_latency.labels(channel='push').time()
def send_push(notification):
    result = fcm_client.send(notification)
    
    status = 'success' if result.success else 'failed'
    notifications_sent.labels(
        channel='push',
        priority=notification['priority'],
        status=status
    ).inc()
    
    return result
```

### Alertas

```yaml
groups:
  - name: notifications
    rules:
      - alert: HighFailureRate
        expr: |
          rate(notifications_sent_total{status="failed"}[5m]) > 100
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "High notification failure rate"
      
      - alert: QueueBacklog
        expr: notification_queue_size > 100000
        for: 10m
        labels:
          severity: critical
        annotations:
          summary: "Notification queue backlog"
```

---

## 18. Trade-offs e Decisões

### 1. Push vs Pull

| Aspecto | Push (Server → Client) | Pull (Client → Server) |
|---------|------------------------|------------------------|
| **Latência** | ✅ Tempo real | ❌ Depende de polling |
| **Bateria** | ✅ Eficiente | ❌ Drena bateria |
| **Complexidade** | ⚠️ Média | ✅ Simples |

**Decisão:** Push para notificações em tempo real

### 2. At-Most-Once vs At-Least-Once

| Garantia | Duplicatas | Perda de Mensagens |
|----------|------------|-------------------|
| **At-Most-Once** | ❌ Não | ✅ Possível |
| **At-Least-Once** | ✅ Possível | ❌ Não |

**Decisão:** At-Least-Once + Deduplication

### 3. Sync vs Async

```python
# Sync (bloqueia até enviar)
def send_notification_sync(user_id, message):
    result = fcm_client.send(user_id, message)
    return result  # Espera resposta

# Async (enfileira e retorna)
def send_notification_async(user_id, message):
    kafka.send('notifications', {
        'user_id': user_id,
        'message': message
    })
    return {'status': 'queued'}
```

**Decisão:** Async para escalabilidade

---

## 19. Perguntas Comuns em Entrevistas

### 1. "Como você garante que notificações não são duplicadas?"

**Resposta:**
- Idempotency keys baseadas em conteúdo
- Deduplicação com Redis (TTL 24h)
- Exactly-once semantics no Kafka (se possível)

### 2. "Como você lida com milhões de notificações simultâneas?"

**Resposta:**
- Message queue (Kafka) para desacoplamento
- Workers escaláveis horizontalmente
- Batch processing quando possível
- Rate limiting por provider

### 3. "Como você prioriza notificações críticas?"

**Resposta:**
- Tópicos Kafka separados por prioridade
- Workers processam critical primeiro
- Bypass de rate limiting para critical
- Múltiplos canais (push + SMS) para critical

### 4. "Como você rastreia se usuário abriu a notificação?"

**Resposta:**
- Push: Callback quando usuário clica
- Email: Pixel de rastreamento + link tracking
- Deep links com parâmetros únicos
- Analytics pipeline para agregar dados

### 5. "Como você respeita preferências do usuário?"

**Resposta:**
- Tabela de preferências no banco
- Cache em Redis para acesso rápido
- Verificação antes de enviar
- Opt-out fácil em cada notificação

---

## 20. Recursos Adicionais

### Providers

- [Firebase Cloud Messaging (FCM)](https://firebase.google.com/docs/cloud-messaging)
- [Apple Push Notification Service (APNs)](https://developer.apple.com/documentation/usernotifications)
- [SendGrid](https://sendgrid.com/)
- [Twilio](https://www.twilio.com/)
- [Amazon SNS](https://aws.amazon.com/sns/)

### Bibliotecas

- [node-pushnotifications](https://github.com/appfeel/node-pushnotifications) (Node.js)
- [py-fcm](https://github.com/olucurious/PyFCM) (Python)
- [web-push](https://github.com/web-push-libs/web-push) (Web Push)

---

## Conclusão

O design de um **Notification System** é complexo e cobre:

✅ **Multi-channel delivery** (push, email, SMS)  
✅ **Priority queues** para notificações críticas  
✅ **User preferences** e quiet hours  
✅ **Template management** com i18n  
✅ **Retry logic** e dead letter queues  
✅ **Analytics** e tracking de engajamento  
✅ **Escalabilidade** para milhões de notificações  

Este design é pedido em entrevistas de:
- **Uber** (notificações de viagem)
- **Amazon** (status de pedidos)
- **Facebook** (notificações sociais)
- **Slack** (menções e mensagens)
- **Airbnb** (reservas e mensagens)

**Próximo passo:** Implemente um sistema de notificações com múltiplos canais! 🚀
