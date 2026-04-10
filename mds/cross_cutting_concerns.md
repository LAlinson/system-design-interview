# Cross-Cutting Concerns: O que são?

## 🎯 Definição Simples

**Cross-cutting concerns** são funcionalidades que "atravessam" (cross-cut) múltiplos módulos/serviços da sua aplicação.

São preocupações que **não pertencem a um único lugar**, mas são necessárias em **vários lugares**.

---

## 📚 Analogia do Mundo Real

Imagine um prédio comercial:

### ❌ Sem Centralização (Problema)
```
Cada escritório tem:
- Seu próprio sistema de segurança
- Seu próprio sistema de incêndio
- Seu próprio sistema de ar-condicionado
- Suas próprias regras de acesso
```

**Problemas**:
- 💸 Caro (duplicação)
- 🔧 Difícil de manter (atualizar 50 escritórios)
- 🐛 Inconsistente (cada um faz diferente)

### ✅ Com Centralização (Solução)
```
Prédio tem sistemas centralizados:
- Segurança na portaria (todos passam por lá)
- Sistema de incêndio central
- Ar-condicionado central
- Controle de acesso único
```

**Benefícios**:
- ✅ Econômico (um sistema para todos)
- ✅ Fácil de manter (atualiza em um lugar)
- ✅ Consistente (mesmas regras para todos)

---

## 💻 No Software

### Exemplos de Cross-Cutting Concerns

#### 1. **Autenticação/Autorização**
```javascript
// ❌ SEM centralização (ruim)
class VehicleService {
  getVehicles(request) {
    // Valida token aqui
    if (!isValidToken(request.token)) throw new Error('Unauthorized');
    
    // Lógica de negócio
    return db.vehicles.findAll();
  }
}

class ReservationService {
  createReservation(request) {
    // Valida token aqui TAMBÉM (duplicado!)
    if (!isValidToken(request.token)) throw new Error('Unauthorized');
    
    // Lógica de negócio
    return db.reservations.create();
  }
}

// Problema: Código de autenticação repetido em TODOS os serviços!
```

```javascript
// ✅ COM centralização (bom)
// API Gateway faz autenticação ANTES de rotear
class APIGateway {
  async handleRequest(request) {
    // 1. Valida token UMA VEZ (centralizado)
    const user = await authService.validateToken(request.token);
    
    // 2. Adiciona user ao contexto
    request.user = user;
    
    // 3. Roteia para serviço correto
    if (request.path.startsWith('/vehicles')) {
      return vehicleService.handle(request);
    }
    if (request.path.startsWith('/reservations')) {
      return reservationService.handle(request);
    }
  }
}

// Serviços não precisam validar token!
class VehicleService {
  getVehicles(request) {
    // request.user já está validado!
    return db.vehicles.findAll();
  }
}
```

#### 2. **Logging**
```javascript
// ❌ SEM centralização
class VehicleService {
  getVehicles(request) {
    console.log(`[${new Date()}] GET /vehicles by ${request.user.id}`);
    // ... lógica
  }
}

class ReservationService {
  createReservation(request) {
    console.log(`[${new Date()}] POST /reservations by ${request.user.id}`);
    // ... lógica
  }
}

// Problema: Formato inconsistente, difícil de mudar
```

```javascript
// ✅ COM centralização
class APIGateway {
  async handleRequest(request) {
    // Logging centralizado
    logger.info({
      method: request.method,
      path: request.path,
      user_id: request.user?.id,
      timestamp: Date.now(),
      request_id: uuid()
    });
    
    const response = await this.routeRequest(request);
    
    logger.info({
      request_id: request.id,
      status: response.status,
      duration_ms: Date.now() - request.startTime
    });
    
    return response;
  }
}

// Serviços não precisam fazer logging de requests!
```

#### 3. **Rate Limiting**
```javascript
// ❌ SEM centralização
class VehicleService {
  getVehicles(request) {
    // Cada serviço implementa seu próprio rate limiting
    const count = await redis.incr(`ratelimit:${request.user.id}`);
    if (count > 100) throw new Error('Too many requests');
    
    // ... lógica
  }
}

// Problema: Duplicado em todos os serviços
```

```javascript
// ✅ COM centralização
class APIGateway {
  async handleRequest(request) {
    // Rate limiting centralizado
    await rateLimiter.check(request.user.id, {
      limit: 100,
      window: '1m'
    });
    
    return this.routeRequest(request);
  }
}
```

#### 4. **CORS (Cross-Origin Resource Sharing)**
```javascript
// ❌ SEM centralização
// Cada serviço configura CORS
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  next();
});

// Problema: Configuração duplicada, pode ser inconsistente
```

```javascript
// ✅ COM centralização
// API Gateway configura CORS uma vez
class APIGateway {
  constructor() {
    this.app.use(cors({
      origin: ['https://kavak.com'],
      credentials: true
    }));
  }
}
```

---

## 📋 Lista Completa de Cross-Cutting Concerns

### Segurança
- ✅ Autenticação (quem é você?)
- ✅ Autorização (o que você pode fazer?)
- ✅ Criptografia (SSL/TLS)
- ✅ Validação de input
- ✅ Proteção contra CSRF/XSS

### Observabilidade
- ✅ Logging (registros)
- ✅ Métricas (performance)
- ✅ Tracing (rastreamento distribuído)
- ✅ Alertas

### Performance
- ✅ Caching
- ✅ Compressão (gzip)
- ✅ Rate limiting
- ✅ Throttling

### Resiliência
- ✅ Retry logic (tentar novamente)
- ✅ Circuit breaker
- ✅ Timeout handling
- ✅ Error handling

### Compliance
- ✅ Auditoria
- ✅ GDPR/LGPD (privacidade)
- ✅ Data retention policies

---

## 🏗️ Onde Centralizar?

### 1. **API Gateway** (Mais comum)
```
Internet → API Gateway → Services
           ↑
           Aqui ficam os cross-cutting concerns:
           - Autenticação
           - Rate limiting
           - Logging
           - CORS
           - SSL termination
```

### 2. **Middleware** (Frameworks web)
```javascript
// Express.js
app.use(authMiddleware);      // Autenticação
app.use(loggingMiddleware);   // Logging
app.use(rateLimitMiddleware); // Rate limiting

app.get('/vehicles', vehicleController.getAll);
```

### 3. **Service Mesh** (Microservices avançados)
```
Istio/Linkerd:
- Cada serviço tem um "sidecar proxy"
- Proxy intercepta todas as chamadas
- Aplica políticas de segurança, retry, etc.
```

### 4. **Aspect-Oriented Programming (AOP)**
```java
// Java com Spring AOP
@Aspect
public class LoggingAspect {
  @Before("execution(* com.kavak.services.*.*(..))")
  public void logBefore(JoinPoint joinPoint) {
    logger.info("Calling: " + joinPoint.getSignature().getName());
  }
}

// Logging é aplicado automaticamente a todos os métodos!
```

---

## 🎯 Benefícios de Centralizar

### 1. **DRY (Don't Repeat Yourself)**
- Código escrito uma vez
- Menos bugs (um lugar para consertar)

### 2. **Consistência**
- Mesmo comportamento em todos os serviços
- Mesmos logs, mesmas regras

### 3. **Manutenibilidade**
- Atualizar em um lugar
- Fácil de testar

### 4. **Separação de Responsabilidades**
- Serviços focam em lógica de negócio
- Gateway/Middleware cuida de infraestrutura

---

## 💡 Exemplo Prático: Kavak

### Sem API Gateway (Ruim)
```
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│   Vehicle    │  │ Reservation  │  │   Payment    │
│   Service    │  │   Service    │  │   Service    │
├──────────────┤  ├──────────────┤  ├──────────────┤
│ Auth ✓       │  │ Auth ✓       │  │ Auth ✓       │
│ Logging ✓    │  │ Logging ✓    │  │ Logging ✓    │
│ Rate Limit ✓ │  │ Rate Limit ✓ │  │ Rate Limit ✓ │
│ CORS ✓       │  │ CORS ✓       │  │ CORS ✓       │
├──────────────┤  ├──────────────┤  ├──────────────┤
│ Business     │  │ Business     │  │ Business     │
│ Logic        │  │ Logic        │  │ Logic        │
└──────────────┘  └──────────────┘  └──────────────┘
```
**Problema**: Código duplicado 3x!

### Com API Gateway (Bom)
```
┌────────────────────────────────────────┐
│          API Gateway                   │
├────────────────────────────────────────┤
│ Auth ✓                                 │
│ Logging ✓                              │
│ Rate Limit ✓                           │
│ CORS ✓                                 │
└────────────────┬───────────────────────┘
                 │
    ┌────────────┼────────────┐
    │            │            │
┌───▼────┐  ┌───▼────┐  ┌───▼────┐
│Vehicle │  │Reserv. │  │Payment │
├────────┤  ├────────┤  ├────────┤
│Business│  │Business│  │Business│
│Logic   │  │Logic   │  │Logic   │
└────────┘  └────────┘  └────────┘
```
**Benefício**: Código centralizado, serviços focam em negócio!

---

## 🎓 Para a Entrevista

Quando mencionar "cross-cutting concerns", explique:

> "Cross-cutting concerns são funcionalidades que atravessam múltiplos serviços, como autenticação, logging e rate limiting. 
> 
> Ao invés de duplicar esse código em cada serviço, centralizo no API Gateway. Isso garante consistência, facilita manutenção e permite que os serviços foquem apenas em lógica de negócio.
> 
> Por exemplo, se precisar mudar o algoritmo de rate limiting, atualizo apenas o gateway, não 20 serviços."

---

## 📚 Resumo Visual

```
Cross-Cutting Concerns = Funcionalidades que "cortam através" de vários módulos

Exemplos:
├─ Autenticação     → Todos os serviços precisam
├─ Logging          → Todos os serviços precisam
├─ Rate Limiting    → Todos os serviços precisam
├─ Error Handling   → Todos os serviços precisam
└─ Monitoring       → Todos os serviços precisam

Solução: Centralizar no API Gateway ou Middleware

Benefício: DRY, Consistência, Manutenibilidade
```

---

## 🚀 Próximos Passos

Agora que você entende cross-cutting concerns, perceba como eles aparecem em:
- Design patterns (Decorator, Proxy)
- Frameworks (Spring AOP, Express middleware)
- Arquitetura (API Gateway, Service Mesh)

É um conceito que você vai usar em **toda** arquitetura de software! 💪
