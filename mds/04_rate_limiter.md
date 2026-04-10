# System Design: Rate Limiter

## 1. Introdução e Contexto

### O que é um Rate Limiter?

Um **Rate Limiter** (limitador de taxa) é um mecanismo que controla a taxa de requisições que um cliente pode fazer a um serviço em um determinado período de tempo. É essencial para proteger sistemas contra sobrecarga, abuso e ataques.

### Casos de Uso Reais

- **Proteção contra DDoS**: Limitar requisições de IPs suspeitos
- **API Quotas**: Planos free vs premium (100 req/hora vs 10,000 req/hora)
- **Prevenção de Spam**: Limitar criação de posts, envio de emails
- **Proteção de Recursos**: Evitar sobrecarga de banco de dados
- **Fair Usage**: Garantir que todos os usuários tenham acesso justo
- **Cost Control**: Limitar uso de APIs pagas (ex: OpenAI, Stripe)

### Exemplos de Empresas

- **Stripe API**: 100 requests/segundo por chave de API
- **GitHub API**: 5,000 requests/hora para usuários autenticados
- **Twitter API**: Diferentes limites por endpoint
- **Google Maps API**: Quotas baseadas em plano de pagamento
- **AWS API Gateway**: Rate limiting configurável

---

## 2. Requisitos Funcionais e Não-Funcionais

### Requisitos Funcionais

1. **Limitar Requisições**
   - Bloquear requisições que excedem o limite
   - Retornar erro HTTP 429 (Too Many Requests)

2. **Múltiplas Regras**
   - Limites por usuário, IP, API key
   - Limites por endpoint
   - Limites globais

3. **Janelas de Tempo**
   - Por segundo, minuto, hora, dia
   - Janelas deslizantes (sliding window)

4. **Headers Informativos**
   - `X-RateLimit-Limit`: Limite total
   - `X-RateLimit-Remaining`: Requisições restantes
   - `X-RateLimit-Reset`: Quando o limite reseta

5. **Configuração Dinâmica**
   - Atualizar limites sem reiniciar serviço
   - Diferentes limites por tier (free, pro, enterprise)

### Requisitos Não-Funcionais

1. **Baixa Latência**: Overhead < 10ms
2. **Alta Disponibilidade**: 99.99% uptime
3. **Escalabilidade**: Suportar milhões de requisições/segundo
4. **Precisão**: Minimizar falsos positivos/negativos
5. **Distribuído**: Funcionar em múltiplos servidores

### Estimativas de Escala

**Suposições:**
- 10,000 servidores API
- 1 milhão de requisições/segundo no total
- 100 requisições/segundo por servidor
- 10 milhões de usuários únicos

**Cálculos:**

**Throughput:**
```
1M requisições/segundo
Cada requisição precisa verificar rate limit
Overhead: < 10ms por verificação
```

**Armazenamento (Redis):**
```
10M usuários × 100 bytes (contador + metadata) = 1 GB
Muito gerenciável em memória
```

---

## 3. Algoritmos de Rate Limiting

### Algoritmo 1: Token Bucket

**Conceito:**
- Imagine um balde que contém tokens
- Cada requisição consome 1 token
- Tokens são adicionados ao balde a uma taxa constante
- Se não há tokens, requisição é rejeitada

**Parâmetros:**
- **Bucket Size**: Capacidade máxima (ex: 100 tokens)
- **Refill Rate**: Taxa de reabastecimento (ex: 10 tokens/segundo)

**Visualização:**
```
Bucket (capacidade: 100 tokens)
┌─────────────────────────┐
│ ████████████░░░░░░░░░░░ │  60 tokens disponíveis
└─────────────────────────┘
   ↑ +10 tokens/segundo

Requisição chega → Consome 1 token → 59 tokens restantes
```

**Implementação:**
```python
import time

class TokenBucket:
    def __init__(self, capacity, refill_rate):
        self.capacity = capacity
        self.refill_rate = refill_rate  # tokens por segundo
        self.tokens = capacity
        self.last_refill = time.time()
    
    def allow_request(self):
        # Reabastecer tokens baseado no tempo decorrido
        now = time.time()
        elapsed = now - self.last_refill
        tokens_to_add = elapsed * self.refill_rate
        
        self.tokens = min(self.capacity, self.tokens + tokens_to_add)
        self.last_refill = now
        
        # Verificar se há tokens disponíveis
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        else:
            return False

# Uso
limiter = TokenBucket(capacity=100, refill_rate=10)

if limiter.allow_request():
    print("Request allowed")
else:
    print("Rate limit exceeded")
```

**Vantagens:**
- ✅ Permite bursts (rajadas) de tráfego
- ✅ Simples de implementar
- ✅ Memória eficiente

**Desvantagens:**
- ❌ Pode permitir bursts muito grandes se bucket estiver cheio
- ❌ Difícil de sincronizar em ambiente distribuído

---

### Algoritmo 2: Leaky Bucket

**Conceito:**
- Imagine um balde com um furo no fundo
- Requisições entram no balde
- Requisições "vazam" do balde a uma taxa constante
- Se balde enche, novas requisições são rejeitadas

**Diferença do Token Bucket:**
- Token Bucket: Controla **consumo** de tokens
- Leaky Bucket: Controla **saída** de requisições

**Visualização:**
```
Requisições entram ↓
┌─────────────────┐
│     ████████    │  Balde (fila)
│     ████████    │
└────────┬────────┘
         │ Vazamento constante
         ↓ (ex: 10 req/segundo)
    Processamento
```

**Implementação:**
```python
import time
from collections import deque

class LeakyBucket:
    def __init__(self, capacity, leak_rate):
        self.capacity = capacity
        self.leak_rate = leak_rate  # requisições por segundo
        self.queue = deque()
        self.last_leak = time.time()
    
    def allow_request(self):
        # Vazar requisições baseado no tempo
        now = time.time()
        elapsed = now - self.last_leak
        leaks = int(elapsed * self.leak_rate)
        
        for _ in range(min(leaks, len(self.queue))):
            self.queue.popleft()
        
        self.last_leak = now
        
        # Verificar se há espaço no balde
        if len(self.queue) < self.capacity:
            self.queue.append(now)
            return True
        else:
            return False

# Uso
limiter = LeakyBucket(capacity=100, leak_rate=10)

if limiter.allow_request():
    print("Request allowed")
else:
    print("Rate limit exceeded")
```

**Vantagens:**
- ✅ Saída constante (smooth traffic)
- ✅ Protege contra bursts

**Desvantagens:**
- ❌ Pode rejeitar requisições legítimas durante bursts
- ❌ Mais complexo que token bucket

---

### Algoritmo 3: Fixed Window Counter

**Conceito:**
- Dividir tempo em janelas fixas (ex: 1 minuto)
- Contar requisições em cada janela
- Resetar contador no início de nova janela

**Visualização:**
```
Janela 1 (13:00:00 - 13:00:59)  Janela 2 (13:01:00 - 13:01:59)
┌─────────────────────────────┐ ┌─────────────────────────────┐
│ Requisições: 95/100         │ │ Requisições: 0/100          │
└─────────────────────────────┘ └─────────────────────────────┘
                                ↑ Reset
```

**Implementação:**
```python
import time

class FixedWindowCounter:
    def __init__(self, limit, window_size):
        self.limit = limit
        self.window_size = window_size  # em segundos
        self.counter = 0
        self.window_start = time.time()
    
    def allow_request(self):
        now = time.time()
        
        # Verificar se estamos em nova janela
        if now - self.window_start >= self.window_size:
            self.counter = 0
            self.window_start = now
        
        # Verificar limite
        if self.counter < self.limit:
            self.counter += 1
            return True
        else:
            return False

# Uso
limiter = FixedWindowCounter(limit=100, window_size=60)  # 100 req/min

if limiter.allow_request():
    print("Request allowed")
else:
    print("Rate limit exceeded")
```

**Vantagens:**
- ✅ Muito simples
- ✅ Memória eficiente

**Desvantagens:**
- ❌ **Problema de borda**: Pode permitir 2x o limite
  ```
  13:00:59 → 100 requisições
  13:01:00 → 100 requisições (nova janela)
  Total em 2 segundos: 200 requisições!
  ```

---

### Algoritmo 4: Sliding Window Log

**Conceito:**
- Manter log (timestamp) de cada requisição
- Ao receber nova requisição, remover timestamps antigos
- Contar requisições na janela deslizante

**Visualização:**
```
Janela deslizante (últimos 60 segundos)
                                    Agora (13:01:30)
                                      ↓
├─────────────────────────────────────┤
13:00:30                          13:01:30

Timestamps: [13:00:35, 13:00:50, 13:01:10, 13:01:25]
Contagem: 4 requisições nos últimos 60 segundos
```

**Implementação:**
```python
import time
from collections import deque

class SlidingWindowLog:
    def __init__(self, limit, window_size):
        self.limit = limit
        self.window_size = window_size  # em segundos
        self.log = deque()
    
    def allow_request(self):
        now = time.time()
        
        # Remover timestamps antigos
        while self.log and self.log[0] <= now - self.window_size:
            self.log.popleft()
        
        # Verificar limite
        if len(self.log) < self.limit:
            self.log.append(now)
            return True
        else:
            return False

# Uso
limiter = SlidingWindowLog(limit=100, window_size=60)

if limiter.allow_request():
    print("Request allowed")
else:
    print("Rate limit exceeded")
```

**Vantagens:**
- ✅ Muito preciso
- ✅ Sem problema de borda

**Desvantagens:**
- ❌ Alto uso de memória (armazena todos os timestamps)
- ❌ Não escala bem para limites altos

---

### Algoritmo 5: Sliding Window Counter (Híbrido)

**Conceito:**
- Combinar Fixed Window Counter com Sliding Window
- Usar duas janelas: atual e anterior
- Estimar contagem na janela deslizante

**Fórmula:**
```
Contagem estimada = 
  (contador_janela_anterior × % sobreposta) + contador_janela_atual
```

**Visualização:**
```
Janela Anterior    Janela Atual
(13:00 - 13:01)   (13:01 - 13:02)
┌──────────────┐  ┌──────────────┐
│ 80 req       │  │ 30 req       │
└──────────────┘  └──────────────┘
                ↑ Agora: 13:01:30 (50% da janela atual)

Estimativa = (80 × 50%) + 30 = 40 + 30 = 70 requisições
```

**Implementação:**
```python
import time

class SlidingWindowCounter:
    def __init__(self, limit, window_size):
        self.limit = limit
        self.window_size = window_size
        self.prev_counter = 0
        self.curr_counter = 0
        self.curr_window_start = time.time()
    
    def allow_request(self):
        now = time.time()
        
        # Verificar se precisamos mudar de janela
        if now - self.curr_window_start >= self.window_size:
            self.prev_counter = self.curr_counter
            self.curr_counter = 0
            self.curr_window_start = now
        
        # Calcular posição na janela atual (0.0 a 1.0)
        position = (now - self.curr_window_start) / self.window_size
        
        # Estimar contagem na janela deslizante
        estimated_count = (
            self.prev_counter * (1 - position) +
            self.curr_counter
        )
        
        # Verificar limite
        if estimated_count < self.limit:
            self.curr_counter += 1
            return True
        else:
            return False

# Uso
limiter = SlidingWindowCounter(limit=100, window_size=60)

if limiter.allow_request():
    print("Request allowed")
else:
    print("Rate limit exceeded")
```

**Vantagens:**
- ✅ Memória eficiente (apenas 2 contadores)
- ✅ Boa precisão
- ✅ Sem problema de borda

**Desvantagens:**
- ❌ Aproximação (não 100% preciso)

---

## 4. Comparação de Algoritmos

| Algoritmo | Memória | Precisão | Permite Bursts | Complexidade |
|-----------|---------|----------|----------------|--------------|
| **Token Bucket** | ✅ Baixa | ⚠️ Boa | ✅ Sim | ✅ Simples |
| **Leaky Bucket** | ⚠️ Média | ✅ Excelente | ❌ Não | ⚠️ Média |
| **Fixed Window** | ✅ Baixa | ❌ Ruim (borda) | ✅ Sim | ✅ Muito Simples |
| **Sliding Log** | ❌ Alta | ✅ Perfeita | ❌ Não | ⚠️ Média |
| **Sliding Counter** | ✅ Baixa | ✅ Boa | ⚠️ Parcial | ⚠️ Média |

### ✅ Recomendação

**Para a maioria dos casos:** **Token Bucket** ou **Sliding Window Counter**

**Justificativa:**
- Memória eficiente
- Boa precisão
- Permite bursts razoáveis (importante para UX)

---

## 5. Implementação Distribuída com Redis

### Desafio

Como implementar rate limiting em um sistema com **múltiplos servidores**?

### Solução: Redis como Store Centralizado

**Arquitetura:**
```mermaid
flowchart LR
    Client --> LB[Load Balancer]
    LB --> API1[API Server 1]
    LB --> API2[API Server 2]
    LB --> API3[API Server N]
    
    API1 & API2 & API3 --> Redis[(Redis<br/>Rate Limit Store)]
```

### Implementação: Token Bucket com Redis

**Lua Script (Atomic Operation):**
```lua
-- token_bucket.lua
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refill_rate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

-- Buscar estado atual
local state = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens = tonumber(state[1]) or capacity
local last_refill = tonumber(state[2]) or now

-- Calcular tokens a adicionar
local elapsed = now - last_refill
local tokens_to_add = elapsed * refill_rate
tokens = math.min(capacity, tokens + tokens_to_add)

-- Verificar se pode processar requisição
if tokens >= 1 then
    tokens = tokens - 1
    redis.call('HMSET', key, 'tokens', tokens, 'last_refill', now)
    redis.call('EXPIRE', key, 3600)  -- TTL 1 hora
    return 1  -- Allowed
else
    return 0  -- Denied
end
```

**Python Client:**
```python
import redis
import time

class DistributedTokenBucket:
    def __init__(self, redis_client, capacity, refill_rate):
        self.redis = redis_client
        self.capacity = capacity
        self.refill_rate = refill_rate
        
        # Carregar Lua script
        with open('token_bucket.lua', 'r') as f:
            self.script = self.redis.register_script(f.read())
    
    def allow_request(self, user_id):
        key = f"rate_limit:{user_id}"
        now = time.time()
        
        result = self.script(
            keys=[key],
            args=[self.capacity, self.refill_rate, now]
        )
        
        return result == 1

# Uso
redis_client = redis.Redis(host='localhost', port=6379)
limiter = DistributedTokenBucket(
    redis_client,
    capacity=100,
    refill_rate=10
)

if limiter.allow_request(user_id='user_123'):
    print("Request allowed")
else:
    print("Rate limit exceeded")
```

### Implementação: Sliding Window Counter com Redis

```python
import redis
import time

class DistributedSlidingWindow:
    def __init__(self, redis_client, limit, window_size):
        self.redis = redis_client
        self.limit = limit
        self.window_size = window_size
    
    def allow_request(self, user_id):
        now = time.time()
        window_id = int(now // self.window_size)
        prev_window_id = window_id - 1
        
        curr_key = f"rate_limit:{user_id}:{window_id}"
        prev_key = f"rate_limit:{user_id}:{prev_window_id}"
        
        # Buscar contadores
        curr_count = int(self.redis.get(curr_key) or 0)
        prev_count = int(self.redis.get(prev_key) or 0)
        
        # Calcular posição na janela
        position = (now % self.window_size) / self.window_size
        
        # Estimar contagem
        estimated_count = prev_count * (1 - position) + curr_count
        
        if estimated_count < self.limit:
            # Incrementar contador
            pipe = self.redis.pipeline()
            pipe.incr(curr_key)
            pipe.expire(curr_key, self.window_size * 2)
            pipe.execute()
            return True
        else:
            return False

# Uso
redis_client = redis.Redis(host='localhost', port=6379)
limiter = DistributedSlidingWindow(
    redis_client,
    limit=100,
    window_size=60
)

if limiter.allow_request(user_id='user_123'):
    print("Request allowed")
else:
    print("Rate limit exceeded")
```

---

## 6. Arquitetura Completa

```mermaid
flowchart TB
    subgraph Client
        App[Application]
    end
    
    subgraph Gateway["API Gateway"]
        LB[Load Balancer]
        Middleware[Rate Limit<br/>Middleware]
    end
    
    subgraph RateLimitService["Rate Limit Service"]
        RuleEngine[Rule Engine]
        Limiter[Rate Limiter]
    end
    
    subgraph Storage["Storage Layer"]
        Redis[(Redis Cluster<br/>Counters)]
        ConfigDB[(PostgreSQL<br/>Rules Config)]
    end
    
    subgraph APIServers["API Servers"]
        API1[API Server 1]
        API2[API Server 2]
    end
    
    subgraph Monitoring
        Metrics[Prometheus]
        Alerts[Alertmanager]
    end
    
    App --> LB
    LB --> Middleware
    
    Middleware --> RuleEngine
    RuleEngine --> ConfigDB
    RuleEngine --> Limiter
    
    Limiter --> Redis
    
    Middleware --> API1 & API2
    
    Limiter --> Metrics
    Metrics --> Alerts
```

---

## 7. Rate Limit Rules Engine

### Configuração de Regras

**Schema (PostgreSQL):**
```sql
CREATE TABLE rate_limit_rules (
    rule_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    resource VARCHAR(100),  -- endpoint, user, ip
    limit_type VARCHAR(20),  -- 'per_user', 'per_ip', 'global'
    max_requests INT NOT NULL,
    window_seconds INT NOT NULL,
    tier VARCHAR(20),  -- 'free', 'pro', 'enterprise'
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Exemplos de regras
INSERT INTO rate_limit_rules (name, resource, limit_type, max_requests, window_seconds, tier)
VALUES
    ('API Free Tier', '/api/*', 'per_user', 100, 3600, 'free'),
    ('API Pro Tier', '/api/*', 'per_user', 10000, 3600, 'pro'),
    ('Login Attempts', '/auth/login', 'per_ip', 5, 300, NULL),
    ('Post Creation', '/api/posts', 'per_user', 10, 60, NULL);
```

### Rule Engine Implementation

```python
class RateLimitRuleEngine:
    def __init__(self, db, redis_client):
        self.db = db
        self.redis = redis_client
        self.rules_cache = {}
        self.cache_ttl = 60  # Cache rules for 1 minute
    
    def get_rules(self, endpoint, user_tier):
        # Buscar regras do cache ou banco
        cache_key = f"rules:{endpoint}:{user_tier}"
        
        rules = self.redis.get(cache_key)
        if rules:
            return json.loads(rules)
        
        # Buscar do banco
        rules = self.db.query("""
            SELECT * FROM rate_limit_rules
            WHERE (resource = ? OR resource LIKE ?)
            AND (tier = ? OR tier IS NULL)
            AND enabled = TRUE
        """, endpoint, f"{endpoint.split('/')[0]}/*", user_tier)
        
        # Cachear
        self.redis.setex(cache_key, self.cache_ttl, json.dumps(rules))
        
        return rules
    
    def check_rate_limit(self, user_id, ip, endpoint, user_tier):
        rules = self.get_rules(endpoint, user_tier)
        
        for rule in rules:
            limiter = self.get_limiter(rule)
            
            # Determinar chave baseado no tipo de limite
            if rule['limit_type'] == 'per_user':
                key = f"{rule['rule_id']}:user:{user_id}"
            elif rule['limit_type'] == 'per_ip':
                key = f"{rule['rule_id']}:ip:{ip}"
            else:  # global
                key = f"{rule['rule_id']}:global"
            
            if not limiter.allow_request(key):
                return False, rule
        
        return True, None
```

---

## 8. Middleware Integration

### Express.js (Node.js)

```javascript
const redis = require('redis');
const client = redis.createClient();

async function rateLimitMiddleware(req, res, next) {
  const userId = req.user?.id || 'anonymous';
  const ip = req.ip;
  const endpoint = req.path;
  
  // Buscar regras aplicáveis
  const rules = await getRules(endpoint, req.user?.tier);
  
  for (const rule of rules) {
    const key = `rate_limit:${rule.id}:${userId}`;
    
    // Implementar token bucket
    const allowed = await checkTokenBucket(key, rule.limit, rule.window);
    
    if (!allowed) {
      // Headers informativos
      res.set({
        'X-RateLimit-Limit': rule.limit,
        'X-RateLimit-Remaining': 0,
        'X-RateLimit-Reset': Math.floor(Date.now() / 1000) + rule.window
      });
      
      return res.status(429).json({
        error: 'Too Many Requests',
        message: `Rate limit exceeded. Try again in ${rule.window} seconds.`
      });
    }
  }
  
  next();
}

// Aplicar middleware
app.use(rateLimitMiddleware);
```

### FastAPI (Python)

```python
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse
import redis

app = FastAPI()
redis_client = redis.Redis(host='localhost', port=6379)

@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    user_id = request.state.user.id if hasattr(request.state, 'user') else 'anonymous'
    endpoint = request.url.path
    
    # Verificar rate limit
    allowed, rule = check_rate_limit(user_id, endpoint)
    
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={
                "error": "Too Many Requests",
                "message": f"Rate limit exceeded. Limit: {rule['max_requests']}/{rule['window_seconds']}s"
            },
            headers={
                "X-RateLimit-Limit": str(rule['max_requests']),
                "X-RateLimit-Remaining": "0",
                "X-RateLimit-Reset": str(int(time.time()) + rule['window_seconds'])
            }
        )
    
    response = await call_next(request)
    return response
```

---

## 9. Response Headers

### Padrão de Headers

```http
HTTP/1.1 200 OK
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 73
X-RateLimit-Reset: 1707661800
Retry-After: 60
```

**Significado:**
- `X-RateLimit-Limit`: Limite máximo de requisições
- `X-RateLimit-Remaining`: Requisições restantes na janela atual
- `X-RateLimit-Reset`: Unix timestamp quando o limite reseta
- `Retry-After`: Segundos até poder tentar novamente (quando 429)

### Implementação

```python
def add_rate_limit_headers(response, user_id, rule):
    # Buscar estado atual
    state = get_rate_limit_state(user_id, rule)
    
    response.headers['X-RateLimit-Limit'] = str(rule['max_requests'])
    response.headers['X-RateLimit-Remaining'] = str(state['remaining'])
    response.headers['X-RateLimit-Reset'] = str(state['reset_time'])
    
    if state['remaining'] == 0:
        response.headers['Retry-After'] = str(state['retry_after'])
    
    return response
```

---

## 10. Estratégias Avançadas

### 1. Rate Limiting por Tier

```python
RATE_LIMITS = {
    'free': {
        'requests_per_hour': 100,
        'requests_per_day': 1000
    },
    'pro': {
        'requests_per_hour': 10000,
        'requests_per_day': 100000
    },
    'enterprise': {
        'requests_per_hour': 1000000,
        'requests_per_day': 10000000
    }
}

def get_user_limits(user_tier):
    return RATE_LIMITS.get(user_tier, RATE_LIMITS['free'])
```

### 2. Adaptive Rate Limiting

Ajustar limites dinamicamente baseado na carga do sistema:

```python
def get_adaptive_limit(base_limit):
    # Buscar métricas do sistema
    cpu_usage = get_cpu_usage()
    memory_usage = get_memory_usage()
    
    # Reduzir limite se sistema está sobrecarregado
    if cpu_usage > 80 or memory_usage > 80:
        return int(base_limit * 0.5)  # 50% do limite
    elif cpu_usage > 60 or memory_usage > 60:
        return int(base_limit * 0.75)  # 75% do limite
    else:
        return base_limit
```

### 3. Whitelist/Blacklist

```python
def check_whitelist_blacklist(ip, user_id):
    # Verificar blacklist
    if redis.sismember('blacklist:ips', ip):
        return False, "IP blacklisted"
    
    if redis.sismember('blacklist:users', user_id):
        return False, "User blacklisted"
    
    # Verificar whitelist (bypass rate limit)
    if redis.sismember('whitelist:ips', ip):
        return True, "Whitelisted"
    
    if redis.sismember('whitelist:users', user_id):
        return True, "Whitelisted"
    
    return None, None  # Aplicar rate limit normal
```

### 4. Cost-based Rate Limiting

Diferentes endpoints consomem diferentes "custos":

```python
ENDPOINT_COSTS = {
    '/api/search': 5,      # Operação cara
    '/api/posts': 1,       # Operação barata
    '/api/analytics': 10,  # Muito cara
}

def check_cost_based_limit(user_id, endpoint):
    cost = ENDPOINT_COSTS.get(endpoint, 1)
    
    # Bucket com capacidade de 1000 "créditos"
    limiter = TokenBucket(capacity=1000, refill_rate=100)
    
    # Consumir créditos baseado no custo
    if limiter.tokens >= cost:
        limiter.tokens -= cost
        return True
    else:
        return False
```

---

## 11. Monitoramento e Alertas

### Métricas Chave

```python
from prometheus_client import Counter, Histogram

# Métricas
rate_limit_requests = Counter(
    'rate_limit_requests_total',
    'Total rate limit checks',
    ['endpoint', 'result']  # result: 'allowed' ou 'denied'
)

rate_limit_latency = Histogram(
    'rate_limit_check_duration_seconds',
    'Rate limit check latency'
)

# Instrumentação
@rate_limit_latency.time()
def check_rate_limit(user_id, endpoint):
    allowed = limiter.allow_request(user_id)
    
    result = 'allowed' if allowed else 'denied'
    rate_limit_requests.labels(endpoint=endpoint, result=result).inc()
    
    return allowed
```

### Alertas

```yaml
# Prometheus Alert Rules
groups:
  - name: rate_limiting
    rules:
      - alert: HighRateLimitDenialRate
        expr: |
          rate(rate_limit_requests_total{result="denied"}[5m]) > 100
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "High rate limit denial rate"
          description: "{{ $value }} requests/sec are being rate limited"
      
      - alert: RateLimitRedisDown
        expr: up{job="redis"} == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Rate limit Redis is down"
```

---

## 12. Escalabilidade e Performance

### Redis Cluster

Para alta disponibilidade e escalabilidade:

```python
from rediscluster import RedisCluster

startup_nodes = [
    {"host": "redis-1", "port": "6379"},
    {"host": "redis-2", "port": "6379"},
    {"host": "redis-3", "port": "6379"}
]

redis_client = RedisCluster(
    startup_nodes=startup_nodes,
    decode_responses=True,
    skip_full_coverage_check=True
)
```

### Caching de Regras

```python
class CachedRuleEngine:
    def __init__(self):
        self.local_cache = {}
        self.cache_ttl = 60
    
    def get_rules(self, endpoint):
        # Cache local (in-memory)
        if endpoint in self.local_cache:
            cached_time, rules = self.local_cache[endpoint]
            if time.time() - cached_time < self.cache_ttl:
                return rules
        
        # Buscar do Redis ou DB
        rules = fetch_rules_from_db(endpoint)
        
        # Atualizar cache local
        self.local_cache[endpoint] = (time.time(), rules)
        
        return rules
```

### Batch Processing

```python
def check_rate_limits_batch(requests):
    """Verificar múltiplas requisições em batch"""
    pipe = redis_client.pipeline()
    
    for req in requests:
        key = f"rate_limit:{req.user_id}"
        pipe.get(key)
    
    results = pipe.execute()
    
    decisions = []
    for i, count in enumerate(results):
        allowed = (count or 0) < LIMIT
        decisions.append(allowed)
    
    return decisions
```

---

## 13. Trade-offs e Decisões

### 1. Precisão vs Performance

| Abordagem | Precisão | Performance | Memória |
|-----------|----------|-------------|---------|
| **Sliding Log** | ✅ Perfeita | ❌ Lenta | ❌ Alta |
| **Sliding Counter** | ⚠️ Boa | ✅ Rápida | ✅ Baixa |
| **Token Bucket** | ⚠️ Boa | ✅ Muito Rápida | ✅ Baixa |

**Decisão:** Token Bucket ou Sliding Counter para produção

### 2. Local vs Distribuído

| Aspecto | Local (in-memory) | Distribuído (Redis) |
|---------|-------------------|---------------------|
| **Latência** | ✅ < 1ms | ⚠️ 1-10ms |
| **Consistência** | ❌ Por servidor | ✅ Global |
| **Escalabilidade** | ❌ Limitada | ✅ Alta |

**Decisão:** Distribuído (Redis) para sistemas multi-servidor

### 3. Sync vs Async

```python
# Sync (bloqueia requisição)
def sync_rate_limit(user_id):
    allowed = limiter.allow_request(user_id)
    if not allowed:
        raise RateLimitExceeded()
    return True

# Async (log e processa depois)
def async_rate_limit(user_id):
    # Sempre permite, mas loga
    kafka.send('rate_limit_events', {
        'user_id': user_id,
        'timestamp': time.time()
    })
    return True
```

**Decisão:** Sync para proteção real, Async para analytics

---

## 14. Perguntas Comuns em Entrevistas

### 1. "Qual algoritmo você escolheria?"

**Resposta:**
- **Token Bucket** para a maioria dos casos (permite bursts, eficiente)
- **Sliding Window Counter** se precisar de mais precisão
- **Leaky Bucket** se precisar de saída constante (ex: processamento de jobs)

### 2. "Como você implementa em sistema distribuído?"

**Resposta:**
- Redis como store centralizado
- Lua scripts para operações atômicas
- Redis Cluster para alta disponibilidade
- Cache local de regras para reduzir latência

### 3. "Como você lida com Redis down?"

**Resposta:**
- **Fail-open**: Permitir todas as requisições (priorizar disponibilidade)
- **Fail-closed**: Bloquear todas (priorizar segurança)
- **Fallback**: Usar rate limiting local temporariamente
- **Circuit breaker**: Detectar falha e mudar estratégia

### 4. "Como você testa rate limiter?"

**Resposta:**
- Unit tests para algoritmos
- Integration tests com Redis
- Load tests para verificar performance
- Chaos engineering (simular falhas do Redis)

### 5. "Como você evita race conditions?"

**Resposta:**
- Usar Lua scripts no Redis (atômico)
- Transações Redis (MULTI/EXEC)
- Locks distribuídos (Redlock) se necessário

---

## 15. Implementações Open-Source

### 1. NGINX Rate Limiting

```nginx
http {
    # Definir zona de rate limiting
    limit_req_zone $binary_remote_addr zone=api_limit:10m rate=10r/s;
    
    server {
        location /api/ {
            limit_req zone=api_limit burst=20 nodelay;
            
            # Headers
            add_header X-RateLimit-Limit 10;
            add_header X-RateLimit-Remaining $limit_req_remaining;
        }
    }
}
```

### 2. Kong API Gateway

```yaml
plugins:
  - name: rate-limiting
    config:
      minute: 100
      hour: 10000
      policy: redis
      redis_host: localhost
      redis_port: 6379
```

### 3. Express Rate Limit (Node.js)

```javascript
const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100, // Limite de 100 requisições
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    client: redisClient
  })
});

app.use('/api/', limiter);
```

---

## 16. Recursos Adicionais

### Papers

- [Generic Cell Rate Algorithm (GCRA)](https://en.wikipedia.org/wiki/Generic_cell_rate_algorithm)
- [Token Bucket Algorithm](https://en.wikipedia.org/wiki/Token_bucket)

### Artigos

- [Stripe: Scaling your API with rate limiters](https://stripe.com/blog/rate-limiters)
- [CloudFlare: How we built rate limiting](https://blog.cloudflare.com/counting-things-a-lot-of-different-things/)

### Bibliotecas

- [go-redis/redis_rate](https://github.com/go-redis/redis_rate) (Go)
- [express-rate-limit](https://github.com/nfriedly/express-rate-limit) (Node.js)
- [slowapi](https://github.com/laurentS/slowapi) (Python/FastAPI)

---

## Conclusão

O design de um **Rate Limiter** é fundamental para:

✅ **Proteção de sistemas** contra sobrecarga e abuso  
✅ **Fair usage** entre usuários  
✅ **Cost control** de APIs pagas  
✅ **Algoritmos eficientes** (Token Bucket, Sliding Window)  
✅ **Implementação distribuída** com Redis  
✅ **Monitoramento** e observabilidade  

Este design é pedido em entrevistas de:
- **Stripe** (API rate limiting)
- **AWS** (API Gateway)
- **Google Cloud** (Cloud Endpoints)
- **Cloudflare** (DDoS protection)
- **Kong** (API Gateway)

**Próximo passo:** Implemente um rate limiter e teste com carga! 🚀
