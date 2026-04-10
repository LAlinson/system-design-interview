# System Design: URL Shortener (Encurtador de URLs)

## 1. Introdução e Contexto

### O que é um URL Shortener?

Um **URL Shortener** (encurtador de URLs) é um serviço que transforma URLs longas em versões curtas e fáceis de compartilhar. Quando um usuário acessa a URL curta, ele é automaticamente redirecionado para a URL original.

### Casos de Uso Reais

- **Compartilhamento em redes sociais**: Twitter tem limite de caracteres
- **Marketing**: URLs curtas são mais atraentes e fáceis de lembrar
- **Analytics**: Rastreamento de cliques e métricas de engajamento
- **QR Codes**: URLs curtas geram QR codes mais simples
- **SMS**: Economia de caracteres em mensagens de texto

### Exemplos de Empresas

- **bit.ly**: Líder de mercado com analytics avançado
- **TinyURL**: Um dos primeiros serviços
- **goo.gl**: Serviço do Google (descontinuado)
- **t.co**: Usado pelo Twitter
- **short.io**: Foco em branding personalizado

---

## 2. Requisitos Funcionais e Não-Funcionais

### Requisitos Funcionais

1. **Encurtamento de URL**
   - Dado uma URL longa, gerar uma URL curta única
   - Exemplo: `https://example.com/very/long/path?param=value` → `https://short.ly/abc123`

2. **Redirecionamento**
   - Quando acessar a URL curta, redirecionar para a URL original
   - Redirecionamento HTTP 301 (permanente) ou 302 (temporário)

3. **URLs Customizadas (Opcional)**
   - Permitir que usuários escolham aliases personalizados
   - Exemplo: `https://short.ly/meu-link`

4. **Expiração de Links (Opcional)**
   - Links podem ter tempo de vida (TTL)
   - Após expiração, retornar erro 404

5. **Analytics (Opcional)**
   - Rastrear número de cliques
   - Informações geográficas
   - Dispositivos e navegadores

### Requisitos Não-Funcionais

1. **Disponibilidade**: 99.99% uptime
2. **Baixa Latência**: Redirecionamento < 100ms
3. **Escalabilidade**: Suportar milhões de URLs
4. **Durabilidade**: URLs não devem ser perdidas
5. **Imprevisibilidade**: URLs curtas não devem ser facilmente adivinhadas (segurança)

### Estimativas de Escala

**Suposições:**
- 100 milhões de URLs encurtadas por mês
- Proporção leitura:escrita = 100:1 (muito mais redirecionamentos que criações)
- URLs armazenadas por 5 anos
- Tamanho médio de URL original: 500 bytes

**Cálculos:**

**Escrita (Criação de URLs):**
```
100M URLs/mês ÷ 30 dias ÷ 24h ÷ 3600s ≈ 40 URLs/segundo
Pico (3x): 120 URLs/segundo
```

**Leitura (Redirecionamentos):**
```
100:1 ratio → 40 × 100 = 4,000 redirecionamentos/segundo
Pico (3x): 12,000 redirecionamentos/segundo
```

**Armazenamento:**
```
100M URLs/mês × 12 meses × 5 anos = 6 bilhões de URLs
6B × 500 bytes = 3 TB de dados
```

**Bandwidth:**
```
Escrita: 40 URLs/s × 500 bytes = 20 KB/s
Leitura: 4,000 URLs/s × 500 bytes = 2 MB/s
```

---

## 3. API Design

### REST API Endpoints

#### 1. Criar URL Curta

```http
POST /api/v1/shorten
Content-Type: application/json

{
  "long_url": "https://example.com/very/long/path",
  "custom_alias": "meu-link",  // opcional
  "expiration_date": "2026-12-31T23:59:59Z"  // opcional
}
```

**Resposta:**
```json
{
  "short_url": "https://short.ly/abc123",
  "long_url": "https://example.com/very/long/path",
  "created_at": "2026-02-11T13:40:00Z",
  "expires_at": "2026-12-31T23:59:59Z"
}
```

#### 2. Redirecionar

```http
GET /{short_code}
```

**Resposta:**
```http
HTTP/1.1 301 Moved Permanently
Location: https://example.com/very/long/path
```

#### 3. Obter Analytics (Opcional)

```http
GET /api/v1/analytics/{short_code}
Authorization: Bearer <token>
```

**Resposta:**
```json
{
  "short_code": "abc123",
  "total_clicks": 15420,
  "clicks_by_date": [...],
  "clicks_by_country": {...},
  "clicks_by_device": {...}
}
```

#### 4. Deletar URL

```http
DELETE /api/v1/urls/{short_code}
Authorization: Bearer <token>
```

---

## 4. Arquitetura de Alto Nível

```mermaid
flowchart TB
    subgraph Client["Cliente"]
        User[Usuário]
    end
    
    subgraph CDN["CDN / Load Balancer"]
        LB[Load Balancer]
    end
    
    subgraph AppLayer["Application Layer"]
        API1[API Server 1]
        API2[API Server 2]
        API3[API Server N]
    end
    
    subgraph CacheLayer["Cache Layer"]
        Redis[(Redis Cache)]
    end
    
    subgraph DataLayer["Data Layer"]
        Primary[(Primary DB<br/>PostgreSQL)]
        Replica1[(Replica 1)]
        Replica2[(Replica 2)]
    end
    
    subgraph IDGen["ID Generation"]
        ZK[Zookeeper /<br/>ID Generator]
    end
    
    subgraph Analytics["Analytics Pipeline"]
        Queue[Message Queue<br/>Kafka]
        Processor[Stream Processor]
        AnalyticsDB[(Analytics DB<br/>ClickHouse)]
    end
    
    User -->|1. Criar URL| LB
    User -->|2. Acessar URL curta| LB
    LB --> API1 & API2 & API3
    
    API1 & API2 & API3 -->|Ler| Redis
    API1 & API2 & API3 -->|Escrever| Primary
    API1 & API2 & API3 -->|Ler| Replica1 & Replica2
    API1 & API2 & API3 -->|Gerar ID| ZK
    
    Redis -.->|Cache miss| Replica1 & Replica2
    Primary -->|Replicação| Replica1 & Replica2
    
    API1 & API2 & API3 -->|Log clicks| Queue
    Queue --> Processor
    Processor --> AnalyticsDB
```

### Componentes Principais

1. **Load Balancer**: Distribui tráfego entre servidores
2. **API Servers**: Stateless, podem escalar horizontalmente
3. **Redis Cache**: Cache de URLs mais acessadas (hot data)
4. **Primary Database**: PostgreSQL para escrita
5. **Read Replicas**: Para redirecionamentos (leitura)
6. **ID Generator**: Gera IDs únicos de forma distribuída
7. **Analytics Pipeline**: Processa cliques de forma assíncrona

---

## 5. Design Detalhado: Geração de Short Code

### Desafio Principal

Como gerar um **short code único** de 6-7 caracteres para cada URL?

### Opção 1: Hash (MD5, SHA-256)

**Como funciona:**
1. Aplicar hash na URL original
2. Pegar os primeiros 6-8 caracteres do hash
3. Converter para Base62 [a-zA-Z0-9]

**Exemplo:**
```python
import hashlib
import base64

def generate_short_code(long_url):
    # Gerar hash MD5
    hash_object = hashlib.md5(long_url.encode())
    hash_hex = hash_object.hexdigest()
    
    # Pegar primeiros 6 caracteres
    short_code = hash_hex[:6]
    return short_code

# Exemplo
url = "https://example.com/long/path"
code = generate_short_code(url)  # "e10adc"
```

**Vantagens:**
- ✅ Simples de implementar
- ✅ Mesma URL sempre gera mesmo código (idempotente)

**Desvantagens:**
- ❌ **Colisões**: Duas URLs diferentes podem gerar mesmo hash
- ❌ Precisa verificar colisões no banco de dados
- ❌ Difícil de escalar com muitas colisões

### Opção 2: Base62 Encoding com Auto-Increment ID

**Como funciona:**
1. Usar um contador auto-incrementado (1, 2, 3, ...)
2. Converter o número para Base62

**Base62 Alphabet:**
```
0-9 (10 dígitos) + a-z (26 letras) + A-Z (26 letras) = 62 caracteres
```

**Exemplo:**
```python
BASE62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def encode_base62(num):
    if num == 0:
        return BASE62[0]
    
    result = []
    while num > 0:
        result.append(BASE62[num % 62])
        num //= 62
    
    return ''.join(reversed(result))

# Exemplos
encode_base62(1)      # "1"
encode_base62(62)     # "10"
encode_base62(1000)   # "g8"
encode_base62(1000000) # "4c92"
```

**Capacidade:**
```
6 caracteres Base62: 62^6 = 56 bilhões de URLs
7 caracteres Base62: 62^7 = 3.5 trilhões de URLs
```

**Vantagens:**
- ✅ Sem colisões (cada ID é único)
- ✅ Previsível e eficiente
- ✅ Curto e compacto

**Desvantagens:**
- ❌ **Previsível**: Usuários podem adivinhar próximas URLs (abc123 → abc124)
- ❌ Expõe volume de URLs criadas
- ❌ Precisa de gerador de ID distribuído

### Opção 3: ID Distribuído (Snowflake-like) + Base62

**Como funciona:**
1. Usar algoritmo tipo **Twitter Snowflake** para gerar IDs únicos
2. Converter para Base62

**Estrutura do Snowflake ID (64 bits):**
```
| 1 bit (unused) | 41 bits (timestamp) | 10 bits (machine ID) | 12 bits (sequence) |
```

**Vantagens:**
- ✅ IDs únicos sem coordenação central
- ✅ Ordenados por tempo
- ✅ Alta performance (milhões de IDs/segundo)

**Desvantagens:**
- ❌ Mais complexo de implementar
- ❌ Ainda previsível

### Opção 4: Random String + Verificação de Colisão

**Como funciona:**
1. Gerar string aleatória de 6-7 caracteres
2. Verificar se já existe no banco
3. Se existir, gerar novamente

**Exemplo:**
```python
import random
import string

def generate_random_code(length=6):
    chars = string.ascii_letters + string.digits
    return ''.join(random.choices(chars, k=length))
```

**Vantagens:**
- ✅ Imprevisível (segurança)
- ✅ Simples de implementar

**Desvantagens:**
- ❌ Precisa verificar colisões
- ❌ Performance degrada com muitas URLs (mais colisões)

### ✅ Solução Recomendada: Base62 + Randomização

**Abordagem Híbrida:**
1. Usar contador distribuído (Zookeeper ou Redis)
2. Converter para Base62
3. **Embaralhar** os caracteres para dificultar previsão

**Exemplo:**
```python
def generate_short_code(counter_id):
    # Converter para Base62
    base62_code = encode_base62(counter_id)
    
    # Pad para 6 caracteres
    base62_code = base62_code.zfill(6)
    
    # Embaralhar (shuffle) usando seed consistente
    # Ou aplicar XOR com número aleatório
    shuffled = shuffle_deterministic(base62_code, counter_id)
    
    return shuffled
```

**Vantagens:**
- ✅ Sem colisões
- ✅ Difícil de prever
- ✅ Alta performance
- ✅ Escalável

---

## 6. Schema de Banco de Dados

### Tabela: `urls`

```sql
CREATE TABLE urls (
    id BIGSERIAL PRIMARY KEY,
    short_code VARCHAR(10) UNIQUE NOT NULL,
    long_url TEXT NOT NULL,
    user_id BIGINT,
    created_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    
    INDEX idx_short_code (short_code),
    INDEX idx_user_id (user_id),
    INDEX idx_created_at (created_at)
);
```

### Tabela: `clicks` (Analytics)

```sql
CREATE TABLE clicks (
    id BIGSERIAL PRIMARY KEY,
    short_code VARCHAR(10) NOT NULL,
    clicked_at TIMESTAMP DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    country VARCHAR(2),
    city VARCHAR(100),
    device_type VARCHAR(20),
    
    INDEX idx_short_code (short_code),
    INDEX idx_clicked_at (clicked_at)
);
```

**Otimização:** Para analytics em alta escala, usar banco de dados colunar como **ClickHouse** ou **Apache Druid**.

---

## 7. Fluxo de Criação de URL

```mermaid
sequenceDiagram
    participant User
    participant API
    participant IDGen as ID Generator
    participant DB as Database
    participant Cache as Redis Cache
    
    User->>API: POST /shorten<br/>{long_url}
    
    API->>API: Validar URL
    
    API->>DB: Verificar se URL já existe
    
    alt URL já existe
        DB-->>API: Retornar short_code existente
    else URL nova
        API->>IDGen: Solicitar novo ID
        IDGen-->>API: ID único (ex: 123456)
        
        API->>API: Converter ID para Base62<br/>(123456 → "w7e")
        
        API->>DB: INSERT (short_code, long_url)
        DB-->>API: Sucesso
        
        API->>Cache: SET short_code → long_url<br/>(TTL: 24h)
    end
    
    API-->>User: {short_url: "short.ly/w7e"}
```

---

## 8. Fluxo de Redirecionamento

```mermaid
sequenceDiagram
    participant User
    participant LB as Load Balancer
    participant API
    participant Cache as Redis Cache
    participant DB as Database (Replica)
    participant Queue as Kafka
    
    User->>LB: GET /w7e
    LB->>API: Encaminhar requisição
    
    API->>Cache: GET w7e
    
    alt Cache HIT
        Cache-->>API: long_url
    else Cache MISS
        API->>DB: SELECT long_url WHERE short_code='w7e'
        DB-->>API: long_url
        API->>Cache: SET w7e → long_url (TTL: 24h)
    end
    
    API->>Queue: Log click event (async)
    
    API-->>User: HTTP 301 Redirect<br/>Location: long_url
    
    User->>User: Navegador redireciona
```

---

## 9. Estratégias de Cache

### Cache de Leitura (Read-Through Cache)

**Política:**
- Cache as URLs mais acessadas (hot data)
- Usar **LRU** (Least Recently Used) eviction
- TTL de 24 horas

**Configuração Redis:**
```redis
SET url:w7e "https://example.com/long/path" EX 86400
```

**Taxa de Hit Esperada:**
- 80-20 rule: 20% das URLs geram 80% do tráfego
- Cache hit rate esperado: ~80%

### Cache de Escrita (Write-Through)

Ao criar nova URL:
1. Escrever no banco de dados
2. Imediatamente adicionar ao cache

**Vantagem:** Primeira leitura já está em cache

---

## 10. Particionamento e Sharding

### Quando Particionar?

Quando um único banco de dados não consegue:
- Armazenar todos os dados (> 1 TB)
- Lidar com o throughput de leitura/escrita

### Estratégia de Sharding: Hash-Based

**Sharding Key:** `short_code`

```python
def get_shard(short_code, num_shards=10):
    hash_value = hash(short_code)
    return hash_value % num_shards

# Exemplo
get_shard("abc123", 10)  # Shard 5
```

**Distribuição:**
```
Shard 0: URLs com hash % 10 == 0
Shard 1: URLs com hash % 10 == 1
...
Shard 9: URLs com hash % 10 == 9
```

**Vantagens:**
- ✅ Distribuição uniforme
- ✅ Simples de implementar

**Desvantagens:**
- ❌ Difícil de adicionar novos shards (requer rehashing)

### Estratégia Alternativa: Range-Based

Particionar por **faixa de IDs**:
```
Shard 0: IDs 0 - 100M
Shard 1: IDs 100M - 200M
Shard 2: IDs 200M - 300M
```

**Vantagens:**
- ✅ Fácil de adicionar novos shards
- ✅ Queries por range são eficientes

**Desvantagens:**
- ❌ Pode ter distribuição desigual (hot shards)

---

## 11. Geração Distribuída de IDs

### Problema

Como gerar IDs únicos em um sistema distribuído sem coordenação central?

### Solução 1: Zookeeper

**Como funciona:**
1. Cada servidor API solicita um **range de IDs** do Zookeeper
2. Exemplo: Servidor 1 recebe IDs 1-1000, Servidor 2 recebe 1001-2000
3. Servidores usam IDs localmente até esgotar o range

**Vantagens:**
- ✅ Sem colisões
- ✅ Baixa latência (não precisa consultar Zookeeper a cada ID)

**Desvantagens:**
- ❌ Dependência do Zookeeper (single point of failure)

### Solução 2: Redis INCR

```redis
INCR url_counter
```

**Vantagens:**
- ✅ Simples
- ✅ Atômico

**Desvantagens:**
- ❌ Redis pode ser bottleneck
- ❌ Single point of failure (sem replicação adequada)

### Solução 3: Snowflake (Twitter)

Gerar IDs localmente sem coordenação:

```
| 41 bits: timestamp | 10 bits: machine ID | 12 bits: sequence |
```

**Capacidade:**
- 1024 máquinas diferentes
- 4096 IDs por milissegundo por máquina
- ~4 milhões de IDs/segundo

**Vantagens:**
- ✅ Sem coordenação central
- ✅ Alta performance
- ✅ IDs ordenados por tempo

---

## 12. Trade-offs e Decisões de Design

### 1. Redirecionamento: 301 vs 302

| Aspecto | 301 (Permanent) | 302 (Temporary) |
|---------|-----------------|-----------------|
| **Cache do navegador** | Sim, navegador pode cachear | Não, sempre consulta servidor |
| **Analytics** | ❌ Pode perder cliques (cache) | ✅ Captura todos os cliques |
| **SEO** | ✅ Transfere PageRank | ❌ Não transfere PageRank |
| **Uso recomendado** | URLs que nunca mudam | URLs que podem mudar |

**Decisão:** Usar **302** para capturar analytics completo.

### 2. SQL vs NoSQL

| Aspecto | SQL (PostgreSQL) | NoSQL (Cassandra) |
|---------|------------------|-------------------|
| **Consistência** | ✅ ACID | ❌ Eventual consistency |
| **Escalabilidade** | ❌ Vertical (com sharding) | ✅ Horizontal nativa |
| **Queries complexas** | ✅ JOINs, agregações | ❌ Limitado |
| **Simplicidade** | ✅ Familiar | ❌ Curva de aprendizado |

**Decisão:** 
- **PostgreSQL** para começar (simplicidade, ACID)
- Migrar para **Cassandra** se precisar escalar além de 10M URLs/dia

### 3. Cache: Redis vs Memcached

| Aspecto | Redis | Memcached |
|---------|-------|-----------|
| **Estruturas de dados** | ✅ Strings, Lists, Sets, Hashes | ❌ Apenas key-value |
| **Persistência** | ✅ Opcional (RDB, AOF) | ❌ Apenas memória |
| **Replicação** | ✅ Master-Slave | ❌ Não nativo |
| **Performance** | ✅ Muito rápido | ✅ Ligeiramente mais rápido |

**Decisão:** **Redis** pela versatilidade e persistência opcional.

---

## 13. Otimizações e Melhorias

### 1. Bloom Filter para Verificação Rápida

**Problema:** Verificar se URL já existe requer query no banco.

**Solução:** Usar **Bloom Filter** para verificação rápida em memória.

```python
from pybloom import BloomFilter

bf = BloomFilter(capacity=1000000, error_rate=0.001)

# Ao criar URL
bf.add(short_code)

# Ao verificar
if short_code in bf:
    # Pode existir, verificar no banco
else:
    # Definitivamente não existe
```

**Vantagens:**
- ✅ Verificação O(1) em memória
- ✅ Reduz queries desnecessárias ao banco

**Desvantagens:**
- ❌ Falsos positivos (mas nunca falsos negativos)

### 2. Pre-generate IDs

Gerar IDs em batch durante períodos de baixo tráfego:

```python
# Background job
def pregenerate_ids():
    ids = generate_batch_ids(count=10000)
    redis.lpush("id_pool", *ids)

# Ao criar URL
short_code = redis.rpop("id_pool")
```

### 3. CDN para Redirecionamento

Usar **CDN** (Cloudflare, Akamai) para cachear redirecionamentos:

**Benefícios:**
- ✅ Latência ultra-baixa (edge locations)
- ✅ Reduz carga nos servidores
- ✅ Proteção contra DDoS

---

## 14. Segurança

### 1. Prevenção de Abuso

**Problemas:**
- Spam de criação de URLs
- URLs maliciosas (phishing, malware)

**Soluções:**
- **Rate Limiting**: Limitar criações por IP/usuário
- **CAPTCHA**: Para usuários não autenticados
- **Blacklist de domínios**: Bloquear domínios maliciosos conhecidos
- **URL Scanning**: Integrar com Google Safe Browsing API

### 2. Proteção contra Enumeração

**Problema:** Atacantes podem tentar adivinhar URLs (abc123, abc124, ...)

**Soluções:**
- Usar IDs não sequenciais (randomização)
- Implementar rate limiting em redirecionamentos
- Monitorar padrões de acesso suspeitos

### 3. HTTPS Obrigatório

Todas as URLs curtas devem usar HTTPS para:
- Prevenir man-in-the-middle attacks
- Proteger privacidade dos usuários

---

## 15. Monitoramento e Métricas

### Métricas Chave (KPIs)

1. **Latência de Redirecionamento**
   - P50, P95, P99
   - Target: < 100ms

2. **Taxa de Sucesso**
   - % de redirecionamentos bem-sucedidos
   - Target: > 99.9%

3. **Cache Hit Rate**
   - % de requisições servidas pelo cache
   - Target: > 80%

4. **Throughput**
   - URLs criadas/segundo
   - Redirecionamentos/segundo

5. **Disponibilidade**
   - Uptime do serviço
   - Target: 99.99%

### Alertas

- Latência P99 > 500ms
- Cache hit rate < 70%
- Taxa de erro > 1%
- Disco > 80% cheio

---

## 16. Disaster Recovery

### Backup Strategy

1. **Database Backups**
   - Backups diários completos
   - Backups incrementais a cada hora
   - Retenção: 30 dias

2. **Replicação Multi-Region**
   - Primary: us-east-1
   - Replica: us-west-2, eu-west-1
   - Failover automático

### Recovery Time Objective (RTO)

- **RTO**: < 5 minutos
- **RPO** (Recovery Point Objective): < 1 hora

---

## 17. Resumo de Decisões Técnicas

| Componente | Tecnologia Escolhida | Justificativa |
|------------|---------------------|---------------|
| **API Server** | Node.js / Go | Alta performance, async I/O |
| **Load Balancer** | NGINX / AWS ALB | Confiável, escalável |
| **Cache** | Redis | Versatilidade, persistência |
| **Database** | PostgreSQL | ACID, confiável, familiar |
| **ID Generation** | Snowflake + Base62 | Sem colisões, distribuído |
| **Analytics** | Kafka + ClickHouse | Alta throughput, queries rápidas |
| **Monitoring** | Prometheus + Grafana | Open-source, poderoso |

---

## 18. Perguntas Comuns em Entrevistas

### 1. "Como você lida com colisões de hash?"

**Resposta:**
- Evitar colisões usando IDs únicos (counter-based)
- Se usar hash, implementar verificação no banco e retry
- Usar Bloom Filter para verificação rápida

### 2. "Como você escala para 1 bilhão de URLs?"

**Resposta:**
- Sharding do banco de dados (hash-based ou range-based)
- Cache distribuído (Redis Cluster)
- Read replicas para redirecionamentos
- CDN para edge caching

### 3. "301 ou 302 redirect?"

**Resposta:**
- **302** se precisar de analytics completo
- **301** se SEO é prioridade e URL nunca muda
- Pode oferecer ambos como opção ao usuário

### 4. "Como você garante que IDs são únicos em sistema distribuído?"

**Resposta:**
- Snowflake algorithm (timestamp + machine ID + sequence)
- Zookeeper para distribuir ranges de IDs
- Redis INCR com replicação

### 5. "Como você previne URLs maliciosas?"

**Resposta:**
- Integração com Google Safe Browsing API
- Blacklist de domínios conhecidos
- Rate limiting por IP
- Moderação manual para usuários suspeitos

---

## 19. Extensões e Melhorias Futuras

1. **QR Code Generation**: Gerar QR codes automaticamente
2. **Link Expiration**: TTL configurável por URL
3. **Password Protection**: URLs protegidas por senha
4. **A/B Testing**: Redirecionar para diferentes URLs baseado em regras
5. **Geolocation Routing**: Redirecionar para URLs diferentes por país
6. **API Rate Limiting**: Limites por tier de usuário (free, premium)
7. **Custom Domains**: Permitir domínios personalizados (brand.short.ly)
8. **Link Preview**: Mostrar preview da página de destino
9. **Browser Extension**: Criar extensão para encurtar URLs rapidamente
10. **Mobile Apps**: Apps iOS/Android

---

## 20. Recursos Adicionais

### Leitura Recomendada

- [System Design Interview – An insider's guide](https://www.amazon.com/System-Design-Interview-insiders-Second/dp/B08CMF2CQF)
- [Designing Data-Intensive Applications](https://www.amazon.com/Designing-Data-Intensive-Applications-Reliable-Maintainable/dp/1449373321)

### Implementações Open-Source

- [YOURLS](https://yourls.org/) - Your Own URL Shortener
- [Polr](https://github.com/cydrobolt/polr) - Modern URL shortener
- [Kutt](https://github.com/thedevs-network/kutt) - Free Modern URL Shortener

### Artigos Técnicos

- [How TinyURL Works](https://www.interviewcake.com/question/python/url-shortener)
- [Bitly Engineering Blog](https://word.bitly.com/)

---

## Conclusão

O design de um **URL Shortener** é um excelente exercício de system design que cobre:

✅ **Geração de IDs únicos** em sistemas distribuídos  
✅ **Estratégias de cache** para alta performance  
✅ **Particionamento de dados** para escalabilidade  
✅ **Trade-offs** entre consistência e disponibilidade  
✅ **Analytics em tempo real** com pipelines de dados  

Este é frequentemente o **primeiro system design** pedido em entrevistas porque:
- É simples de entender
- Mas tem profundidade técnica suficiente
- Permite explorar muitos conceitos fundamentais

**Próximo passo:** Pratique desenhando este sistema no quadro branco em 45 minutos! 🚀
