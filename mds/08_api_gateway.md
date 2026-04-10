# System Design: API Gateway

## 1. Introdução

Um **API Gateway** é um ponto de entrada único para todas as requisições de clientes para microserviços backend. Atua como um reverse proxy que roteia requisições, agrega respostas e fornece funcionalidades cross-cutting.

**Exemplos:** AWS API Gateway, Kong, NGINX, Apigee

---

## 2. Requisitos

### Funcionais
1. **Routing**: Rotear requisições para microserviços corretos
2. **Authentication/Authorization**: Validar tokens JWT, API keys
3. **Rate Limiting**: Limitar requisições por cliente
4. **Load Balancing**: Distribuir carga entre instâncias
5. **Request/Response Transformation**: Modificar headers, body
6. **Caching**: Cachear respostas frequentes
7. **Logging & Monitoring**: Rastrear todas as requisições
8. **Circuit Breaker**: Proteger contra falhas em cascata

### Não-Funcionais
1. **Baixa Latência**: Overhead < 10ms
2. **Alta Disponibilidade**: 99.99% uptime
3. **Escalabilidade**: Milhões de req/segundo
4. **Segurança**: TLS, proteção contra ataques

---

## 3. Arquitetura

```mermaid
flowchart TB
    Clients[Clients<br/>Mobile/Web] --> LB[Load Balancer]
    
    subgraph APIGateway["API Gateway Cluster"]
        GW1[Gateway 1]
        GW2[Gateway 2]
        GW3[Gateway N]
    end
    
    subgraph Middleware["Middleware Pipeline"]
        Auth[Authentication]
        RateLimit[Rate Limiter]
        Transform[Transformer]
        Cache[Cache]
        Logger[Logger]
    end
    
    subgraph Services["Microservices"]
        UserService[User Service]
        OrderService[Order Service]
        PaymentService[Payment Service]
    end
    
    subgraph Storage["Storage"]
        Redis[(Redis<br/>Cache & Rate Limit)]
        ConfigDB[(Config DB)]
    end
    
    LB --> GW1 & GW2 & GW3
    GW1 & GW2 & GW3 --> Auth --> RateLimit --> Transform --> Cache --> Logger
    
    Logger --> UserService & OrderService & PaymentService
    
    Auth & RateLimit & Cache --> Redis
    GW1 & GW2 & GW3 --> ConfigDB
```

---

## 4. Componentes Principais

### Request Router

```python
class RequestRouter:
    def __init__(self):
        self.routes = self.load_routes()
    
    def load_routes(self):
        return {
            '/api/users/*': {
                'service': 'user-service',
                'url': 'http://user-service:8080',
                'methods': ['GET', 'POST', 'PUT', 'DELETE']
            },
            '/api/orders/*': {
                'service': 'order-service',
                'url': 'http://order-service:8080',
                'methods': ['GET', 'POST']
            },
            '/api/payments/*': {
                'service': 'payment-service',
                'url': 'http://payment-service:8080',
                'methods': ['POST']
            }
        }
    
    def route(self, request):
        path = request.path
        
        for pattern, config in self.routes.items():
            if self.match_pattern(path, pattern):
                if request.method not in config['methods']:
                    raise MethodNotAllowed()
                
                return config['url'] + path.replace('/api', '')
        
        raise RouteNotFound()
    
    def match_pattern(self, path, pattern):
        # Implementar matching com wildcards
        import re
        regex = pattern.replace('*', '.*')
        return re.match(regex, path) is not None
```

### Authentication Middleware

```python
import jwt

class AuthenticationMiddleware:
    def __init__(self, secret_key):
        self.secret_key = secret_key
    
    def authenticate(self, request):
        # Extrair token do header
        auth_header = request.headers.get('Authorization')
        
        if not auth_header or not auth_header.startswith('Bearer '):
            raise Unauthorized('Missing or invalid authorization header')
        
        token = auth_header.split(' ')[1]
        
        try:
            # Validar JWT
            payload = jwt.decode(token, self.secret_key, algorithms=['HS256'])
            
            # Adicionar user info ao request
            request.user = {
                'user_id': payload['user_id'],
                'roles': payload.get('roles', [])
            }
            
            return True
        
        except jwt.ExpiredSignatureError:
            raise Unauthorized('Token expired')
        except jwt.InvalidTokenError:
            raise Unauthorized('Invalid token')
```

### Rate Limiting Middleware

```python
class RateLimitingMiddleware:
    def __init__(self, redis_client):
        self.redis = redis_client
    
    def check_rate_limit(self, request):
        # Identificar cliente (user_id ou IP)
        client_id = request.user.get('user_id') or request.remote_addr
        
        # Chave para rate limiting
        key = f"rate_limit:{client_id}"
        
        # Sliding window counter
        now = time.time()
        window = 60  # 1 minuto
        limit = 100  # 100 requisições/minuto
        
        # Incrementar contador
        pipe = self.redis.pipeline()
        pipe.zadd(key, {now: now})
        pipe.zremrangebyscore(key, 0, now - window)
        pipe.zcard(key)
        pipe.expire(key, window)
        results = pipe.execute()
        
        count = results[2]
        
        if count > limit:
            raise RateLimitExceeded(f'Rate limit exceeded: {count}/{limit}')
        
        # Adicionar headers
        request.rate_limit_remaining = limit - count
        
        return True
```

---

## 5. Request Aggregation

### Backend for Frontend (BFF) Pattern

```python
class RequestAggregator:
    async def get_user_dashboard(self, user_id):
        # Fazer múltiplas chamadas em paralelo
        user_info, orders, recommendations = await asyncio.gather(
            self.user_service.get_user(user_id),
            self.order_service.get_user_orders(user_id),
            self.recommendation_service.get_recommendations(user_id)
        )
        
        # Agregar respostas
        return {
            'user': user_info,
            'recent_orders': orders[:5],
            'recommendations': recommendations
        }
```

---

## 6. Circuit Breaker

```python
from enum import Enum
import time

class CircuitState(Enum):
    CLOSED = 'closed'      # Normal operation
    OPEN = 'open'          # Failing, reject requests
    HALF_OPEN = 'half_open'  # Testing if service recovered

class CircuitBreaker:
    def __init__(self, failure_threshold=5, timeout=60):
        self.failure_threshold = failure_threshold
        self.timeout = timeout
        self.failure_count = 0
        self.last_failure_time = None
        self.state = CircuitState.CLOSED
    
    def call(self, func, *args, **kwargs):
        if self.state == CircuitState.OPEN:
            if time.time() - self.last_failure_time > self.timeout:
                self.state = CircuitState.HALF_OPEN
            else:
                raise CircuitBreakerOpen('Service unavailable')
        
        try:
            result = func(*args, **kwargs)
            
            if self.state == CircuitState.HALF_OPEN:
                self.state = CircuitState.CLOSED
                self.failure_count = 0
            
            return result
        
        except Exception as e:
            self.failure_count += 1
            self.last_failure_time = time.time()
            
            if self.failure_count >= self.failure_threshold:
                self.state = CircuitState.OPEN
            
            raise e

# Uso
breaker = CircuitBreaker()

try:
    response = breaker.call(requests.get, 'http://user-service/api/users/123')
except CircuitBreakerOpen:
    # Retornar resposta em cache ou erro amigável
    return cached_response
```

---

## 7. Response Caching

```python
class CachingMiddleware:
    def __init__(self, redis_client):
        self.redis = redis_client
    
    def get_cached_response(self, request):
        # Gerar cache key
        cache_key = self.generate_cache_key(request)
        
        # Buscar do cache
        cached = self.redis.get(cache_key)
        
        if cached:
            return json.loads(cached)
        
        return None
    
    def cache_response(self, request, response, ttl=300):
        # Apenas cachear GET requests com status 200
        if request.method != 'GET' or response.status_code != 200:
            return
        
        cache_key = self.generate_cache_key(request)
        
        # Cachear resposta
        self.redis.setex(
            cache_key,
            ttl,
            json.dumps({
                'status_code': response.status_code,
                'headers': dict(response.headers),
                'body': response.text
            })
        )
    
    def generate_cache_key(self, request):
        # Incluir path, query params, e headers relevantes
        key_parts = [
            request.path,
            request.query_string,
            request.headers.get('Accept', '')
        ]
        
        key_string = '|'.join(str(p) for p in key_parts)
        return f"cache:{hashlib.md5(key_string.encode()).hexdigest()}"
```

---

## 8. Request/Response Transformation

```python
class TransformationMiddleware:
    def transform_request(self, request):
        # Adicionar headers padrão
        request.headers['X-Gateway-Version'] = '1.0'
        request.headers['X-Request-ID'] = str(uuid.uuid4())
        
        # Transformar body (ex: converter XML para JSON)
        if request.headers.get('Content-Type') == 'application/xml':
            request.body = self.xml_to_json(request.body)
            request.headers['Content-Type'] = 'application/json'
        
        return request
    
    def transform_response(self, response):
        # Remover headers internos
        response.headers.pop('X-Internal-Service', None)
        
        # Adicionar CORS headers
        response.headers['Access-Control-Allow-Origin'] = '*'
        
        # Transformar formato de erro
        if response.status_code >= 400:
            response.body = self.standardize_error(response.body)
        
        return response
    
    def standardize_error(self, error_body):
        return {
            'error': {
                'code': error_body.get('code', 'UNKNOWN_ERROR'),
                'message': error_body.get('message', 'An error occurred'),
                'details': error_body.get('details')
            }
        }
```

---

## 9. Load Balancing

```python
from enum import Enum
import random

class LoadBalancingStrategy(Enum):
    ROUND_ROBIN = 'round_robin'
    LEAST_CONNECTIONS = 'least_connections'
    RANDOM = 'random'
    WEIGHTED = 'weighted'

class LoadBalancer:
    def __init__(self, strategy=LoadBalancingStrategy.ROUND_ROBIN):
        self.strategy = strategy
        self.current_index = 0
        self.connections = {}  # {instance: connection_count}
    
    def select_instance(self, instances):
        if self.strategy == LoadBalancingStrategy.ROUND_ROBIN:
            instance = instances[self.current_index % len(instances)]
            self.current_index += 1
            return instance
        
        elif self.strategy == LoadBalancingStrategy.LEAST_CONNECTIONS:
            return min(instances, key=lambda i: self.connections.get(i, 0))
        
        elif self.strategy == LoadBalancingStrategy.RANDOM:
            return random.choice(instances)
        
        elif self.strategy == LoadBalancingStrategy.WEIGHTED:
            # Weighted random selection
            weights = [i.weight for i in instances]
            return random.choices(instances, weights=weights)[0]
```

---

## 10. Service Discovery

```python
class ServiceRegistry:
    def __init__(self, consul_client):
        self.consul = consul_client
    
    def get_service_instances(self, service_name):
        # Buscar instâncias saudáveis do Consul
        index, services = self.consul.health.service(
            service_name,
            passing=True  # Apenas instâncias saudáveis
        )
        
        instances = []
        for service in services:
            instances.append({
                'host': service['Service']['Address'],
                'port': service['Service']['Port'],
                'weight': service['Service'].get('Weights', {}).get('Passing', 1)
            })
        
        return instances
    
    def register_service(self, service_name, host, port):
        self.consul.agent.service.register(
            name=service_name,
            service_id=f"{service_name}-{host}-{port}",
            address=host,
            port=port,
            check={
                'http': f'http://{host}:{port}/health',
                'interval': '10s',
                'timeout': '5s'
            }
        )
```

---

## 11. Logging & Monitoring

```python
import logging
from prometheus_client import Counter, Histogram

# Métricas
request_count = Counter(
    'gateway_requests_total',
    'Total requests',
    ['method', 'path', 'status']
)

request_duration = Histogram(
    'gateway_request_duration_seconds',
    'Request duration',
    ['method', 'path']
)

class LoggingMiddleware:
    def __init__(self):
        self.logger = logging.getLogger('api_gateway')
    
    def log_request(self, request, response, duration):
        # Structured logging
        self.logger.info('Request processed', extra={
            'request_id': request.headers.get('X-Request-ID'),
            'method': request.method,
            'path': request.path,
            'status_code': response.status_code,
            'duration_ms': duration * 1000,
            'user_id': request.user.get('user_id') if hasattr(request, 'user') else None,
            'ip': request.remote_addr
        })
        
        # Prometheus metrics
        request_count.labels(
            method=request.method,
            path=request.path,
            status=response.status_code
        ).inc()
        
        request_duration.labels(
            method=request.method,
            path=request.path
        ).observe(duration)
```

---

## 12. API Versioning

```python
class VersioningMiddleware:
    def get_api_version(self, request):
        # Opção 1: URL path versioning
        # /api/v1/users vs /api/v2/users
        match = re.match(r'/api/v(\d+)/', request.path)
        if match:
            return int(match.group(1))
        
        # Opção 2: Header versioning
        # Accept: application/vnd.myapi.v2+json
        accept = request.headers.get('Accept', '')
        match = re.search(r'\.v(\d+)\+', accept)
        if match:
            return int(match.group(1))
        
        # Default version
        return 1
    
    def route_to_version(self, request, version):
        if version == 1:
            return 'http://api-v1:8080'
        elif version == 2:
            return 'http://api-v2:8080'
        else:
            raise UnsupportedVersion(f'Version {version} not supported')
```

---

## 13. Security

### API Key Validation

```python
class APIKeyMiddleware:
    def __init__(self, db):
        self.db = db
    
    def validate_api_key(self, request):
        api_key = request.headers.get('X-API-Key')
        
        if not api_key:
            raise Unauthorized('API key required')
        
        # Buscar do banco (com cache)
        key_info = self.get_api_key_info(api_key)
        
        if not key_info:
            raise Unauthorized('Invalid API key')
        
        if key_info['expires_at'] < datetime.now():
            raise Unauthorized('API key expired')
        
        # Adicionar info ao request
        request.api_key_info = key_info
        
        return True
    
    @lru_cache(maxsize=10000)
    def get_api_key_info(self, api_key):
        return self.db.query("""
            SELECT * FROM api_keys
            WHERE key_hash = ? AND active = TRUE
        """, hashlib.sha256(api_key.encode()).hexdigest())
```

### IP Whitelisting

```python
class IPWhitelistMiddleware:
    def __init__(self):
        self.whitelist = self.load_whitelist()
    
    def check_ip(self, request):
        client_ip = request.remote_addr
        
        if client_ip not in self.whitelist:
            raise Forbidden(f'IP {client_ip} not whitelisted')
        
        return True
```

---

## 14. Configuration Management

```yaml
# gateway-config.yaml
routes:
  - path: /api/users/*
    service: user-service
    methods: [GET, POST, PUT, DELETE]
    auth_required: true
    rate_limit: 100/minute
    cache_ttl: 300
    timeout: 5s
  
  - path: /api/orders/*
    service: order-service
    methods: [GET, POST]
    auth_required: true
    rate_limit: 50/minute
    circuit_breaker:
      failure_threshold: 5
      timeout: 60s

middleware:
  - authentication
  - rate_limiting
  - caching
  - logging
```

---

## 15. Perguntas de Entrevista

**1. Por que usar API Gateway?**
- Single entry point
- Centralizar autenticação, rate limiting
- Simplificar clientes
- Ocultar complexidade de microserviços

**2. Como você lida com falhas de serviços?**
- Circuit breaker
- Retry com exponential backoff
- Fallback para cache
- Timeout adequado

**3. Como você escala API Gateway?**
- Stateless (horizontal scaling)
- Load balancer na frente
- Cache distribuído (Redis)
- Service discovery dinâmico

**4. API Gateway vs Service Mesh?**
- Gateway: Edge, entrada externa
- Service Mesh: Service-to-service interno
- Podem coexistir

---

## Conclusão

API Gateway é essencial para:
- ✅ Microservices architecture
- ✅ Centralizar cross-cutting concerns
- ✅ Simplificar clientes
- ✅ Segurança e observabilidade

**Empresas:** Amazon (AWS API Gateway), Google (Apigee), Kong, NGINX
