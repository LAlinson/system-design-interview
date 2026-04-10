# System Design: News Feed / Timeline (Facebook/Twitter)

## 1. Introdução e Contexto

### O que é um News Feed?

Um **News Feed** (feed de notícias) ou **Timeline** é uma funcionalidade que agrega e exibe conteúdo relevante para um usuário em ordem cronológica ou ranqueada. É o coração de redes sociais modernas.

### Casos de Uso Reais

- **Feed de Posts**: Ver atualizações de amigos e páginas seguidas
- **Timeline Personalizada**: Conteúdo ranqueado por relevância
- **Infinite Scroll**: Carregar mais conteúdo conforme usuário rola
- **Real-time Updates**: Novos posts aparecem automaticamente
- **Interações**: Likes, comentários, compartilhamentos
- **Conteúdo Misto**: Texto, fotos, vídeos, links

### Exemplos de Empresas

- **Facebook**: Feed algorítmico com ML para relevância
- **Twitter**: Timeline cronológica + "For You" algorítmica
- **Instagram**: Feed visual com stories e reels
- **LinkedIn**: Feed profissional com posts e artigos
- **TikTok**: Feed "For You" altamente personalizado

---

## 2. Requisitos Funcionais e Não-Funcionais

### Requisitos Funcionais

1. **Publicar Post**
   - Usuário pode criar post (texto, imagem, vídeo)
   - Suporte a hashtags e menções (@user)

2. **Ver Feed**
   - Usuário vê posts de pessoas que segue
   - Feed ordenado (cronológico ou ranqueado)

3. **Interações**
   - Like/Unlike
   - Comentar
   - Compartilhar

4. **Seguir/Deixar de Seguir**
   - Usuário pode seguir outros usuários
   - Pode deixar de seguir

5. **Paginação**
   - Carregar feed em páginas (infinite scroll)
   - Cursor-based pagination

6. **Notificações**
   - Notificar quando alguém interage com seu post
   - Notificar quando alguém te segue

### Requisitos Não-Funcionais

1. **Escalabilidade**: Suportar 1 bilhão de usuários
2. **Baixa Latência**: Feed carrega em < 500ms
3. **Disponibilidade**: 99.99% uptime
4. **Consistência Eventual**: OK se feed não é 100% atualizado instantaneamente
5. **Personalização**: Feed relevante para cada usuário

### Estimativas de Escala

**Suposições (escala Facebook):**
- 1 bilhão de usuários ativos diários (DAU)
- Cada usuário segue 200 pessoas em média
- Cada usuário cria 2 posts por dia
- Cada usuário visualiza feed 5 vezes por dia
- Cada visualização carrega 20 posts

**Cálculos:**

**Criação de Posts:**
```
1B usuários × 2 posts/dia = 2 bilhões de posts/dia
2B ÷ 86,400 segundos ≈ 23,000 posts/segundo
Pico (3x): 69,000 posts/segundo
```

**Leitura de Feed:**
```
1B usuários × 5 visualizações/dia = 5 bilhões de visualizações/dia
5B ÷ 86,400 segundos ≈ 58,000 visualizações/segundo
Pico (3x): 174,000 visualizações/segundo
```

**Armazenamento (5 anos):**
```
2B posts/dia × 365 dias × 5 anos = 3.65 trilhões de posts
Tamanho médio por post: 1 KB (texto + metadata)
3.65T × 1 KB = 3.65 PB
```

**Fan-out (escrita):**
```
1 post × 200 seguidores = 200 escritas no feed
23,000 posts/s × 200 = 4.6 milhões de escritas/segundo
```

---

## 3. API Design

### REST API Endpoints

#### 1. Criar Post

```http
POST /api/v1/posts
Authorization: Bearer <token>
Content-Type: application/json

{
  "content": "Olá mundo! #systemdesign",
  "media_urls": ["https://cdn.example.com/photo.jpg"],
  "visibility": "public"  // public, friends, private
}
```

**Resposta:**
```json
{
  "post_id": "post_123",
  "user_id": "user_456",
  "content": "Olá mundo! #systemdesign",
  "created_at": "2026-02-11T13:40:00Z",
  "likes_count": 0,
  "comments_count": 0
}
```

#### 2. Obter Feed do Usuário

```http
GET /api/v1/feed?limit=20&cursor=eyJwb3N0X2lkIjoiMTIzIn0
Authorization: Bearer <token>
```

**Resposta:**
```json
{
  "posts": [
    {
      "post_id": "post_789",
      "user": {
        "user_id": "user_456",
        "username": "joao",
        "avatar_url": "https://..."
      },
      "content": "Estudando system design!",
      "created_at": "2026-02-11T13:35:00Z",
      "likes_count": 42,
      "comments_count": 5,
      "is_liked_by_me": false
    },
    ...
  ],
  "next_cursor": "eyJwb3N0X2lkIjoiNzg5In0",
  "has_more": true
}
```

#### 3. Like/Unlike Post

```http
POST /api/v1/posts/{post_id}/like
Authorization: Bearer <token>
```

```http
DELETE /api/v1/posts/{post_id}/like
Authorization: Bearer <token>
```

#### 4. Comentar

```http
POST /api/v1/posts/{post_id}/comments
Authorization: Bearer <token>

{
  "content": "Ótimo post!"
}
```

#### 5. Seguir Usuário

```http
POST /api/v1/users/{user_id}/follow
Authorization: Bearer <token>
```

---

## 4. Arquitetura de Alto Nível

```mermaid
flowchart TB
    subgraph Clients
        Mobile[Mobile App]
        Web[Web App]
    end
    
    subgraph Gateway["API Gateway"]
        LB[Load Balancer]
        API[API Servers]
    end
    
    subgraph PostService["Post Service"]
        PostAPI[Post API]
        PostDB[(PostgreSQL<br/>Posts)]
    end
    
    subgraph FeedService["Feed Service"]
        FeedGen[Feed Generator]
        FeedCache[(Redis<br/>Feed Cache)]
    end
    
    subgraph FanoutService["Fanout Service"]
        Kafka[Kafka]
        FanoutWorker[Fanout Workers]
    end
    
    subgraph GraphService["Social Graph Service"]
        GraphAPI[Graph API]
        GraphDB[(Neo4j<br/>Followers/Following)]
    end
    
    subgraph MediaService["Media Service"]
        MediaAPI[Media API]
        S3[(S3<br/>Images/Videos)]
        CDN[CloudFront CDN]
    end
    
    subgraph RankingService["Ranking Service"]
        MLModel[ML Model]
        FeatureStore[(Feature Store)]
    end
    
    Mobile & Web --> LB
    LB --> API
    
    API --> PostAPI
    API --> FeedGen
    API --> GraphAPI
    API --> MediaAPI
    
    PostAPI --> PostDB
    PostAPI --> Kafka
    
    Kafka --> FanoutWorker
    FanoutWorker --> FeedCache
    FanoutWorker --> GraphAPI
    
    FeedGen --> FeedCache
    FeedGen --> MLModel
    FeedGen --> PostDB
    
    GraphAPI --> GraphDB
    
    MediaAPI --> S3
    S3 --> CDN
    CDN --> Mobile & Web
    
    MLModel --> FeatureStore
```

### Componentes Principais

1. **Post Service**: Gerencia criação e armazenamento de posts
2. **Feed Service**: Gera e serve feeds personalizados
3. **Fanout Service**: Distribui posts para feeds de seguidores
4. **Social Graph Service**: Gerencia relações (followers/following)
5. **Media Service**: Armazena e serve mídia
6. **Ranking Service**: Rankeia posts por relevância usando ML

---

## 5. Design Detalhado: Fan-out Strategies

### O Desafio Principal

Quando usuário publica um post, como distribuir para feeds de todos os seguidores?

### Opção 1: Fan-out on Write (Push Model)

**Como funciona:**
1. Usuário A (com 1000 seguidores) publica post
2. Sistema **imediatamente** escreve o post no feed de cada um dos 1000 seguidores
3. Quando seguidor abre o app, feed já está pronto

**Fluxo:**
```mermaid
sequenceDiagram
    participant User as User A<br/>(Publisher)
    participant API
    participant Kafka
    participant Fanout as Fanout Worker
    participant Graph as Social Graph
    participant Cache as Feed Cache
    
    User->>API: Create post
    API->>Kafka: Publish post event
    
    Kafka->>Fanout: Process post
    Fanout->>Graph: Get followers of User A
    Graph-->>Fanout: [follower_1, follower_2, ..., follower_1000]
    
    loop For each follower
        Fanout->>Cache: LPUSH feed:follower_id post_id
    end
    
    Fanout-->>API: Fanout complete
    API-->>User: Post published
```

**Implementação:**
```python
def fanout_on_write(post_id, user_id):
    # Buscar seguidores
    followers = get_followers(user_id)
    
    # Escrever no feed de cada seguidor
    for follower_id in followers:
        redis.lpush(f"feed:{follower_id}", post_id)
        redis.ltrim(f"feed:{follower_id}", 0, 999)  # Manter apenas últimos 1000
```

**Vantagens:**
- ✅ **Leitura muito rápida**: Feed já está pronto
- ✅ Simples de implementar
- ✅ Boa para usuários com poucos seguidores

**Desvantagens:**
- ❌ **Escrita lenta**: Celebridade com 100M seguidores = 100M escritas
- ❌ Alto uso de armazenamento (duplicação)
- ❌ Desperdício se seguidor nunca abrir o app

### Opção 2: Fan-out on Read (Pull Model)

**Como funciona:**
1. Usuário A publica post
2. Sistema apenas armazena o post
3. Quando seguidor abre feed, sistema **busca** posts de todos que ele segue

**Fluxo:**
```mermaid
sequenceDiagram
    participant User as User B<br/>(Follower)
    participant API
    participant Graph as Social Graph
    participant PostDB as Post Database
    
    User->>API: Get feed
    API->>Graph: Get users that User B follows
    Graph-->>API: [user_1, user_2, ..., user_200]
    
    API->>PostDB: Get recent posts from [user_1, ..., user_200]
    PostDB-->>API: Posts
    
    API->>API: Merge and sort posts
    API-->>User: Feed
```

**Implementação:**
```python
def fanout_on_read(user_id, limit=20):
    # Buscar quem o usuário segue
    following = get_following(user_id)
    
    # Buscar posts recentes de cada um
    posts = []
    for followed_user_id in following:
        user_posts = get_recent_posts(followed_user_id, limit=10)
        posts.extend(user_posts)
    
    # Ordenar por timestamp
    posts.sort(key=lambda p: p.created_at, reverse=True)
    
    return posts[:limit]
```

**Vantagens:**
- ✅ **Escrita rápida**: Apenas armazena o post
- ✅ Sem desperdício (só busca quando necessário)
- ✅ Bom para celebridades (muitos seguidores)

**Desvantagens:**
- ❌ **Leitura lenta**: Precisa buscar e mesclar de múltiplas fontes
- ❌ Complexo de otimizar
- ❌ Alto custo computacional na leitura

### ✅ Opção 3: Hybrid Approach (Solução Recomendada)

**Estratégia:**
- **Usuários normais** (< 10K seguidores): Fan-out on write
- **Celebridades** (> 10K seguidores): Fan-out on read
- **Feed híbrido**: Combinar ambos

**Implementação:**
```python
def create_post(user_id, content):
    post = save_post(user_id, content)
    
    follower_count = get_follower_count(user_id)
    
    if follower_count < 10000:
        # Fan-out on write
        fanout_to_followers(post.id, user_id)
    else:
        # Fan-out on read (celebridade)
        mark_as_celebrity(user_id)
    
    return post

def get_feed(user_id, limit=20):
    # Parte 1: Posts de usuários normais (já no cache)
    cached_posts = redis.lrange(f"feed:{user_id}", 0, limit)
    
    # Parte 2: Posts de celebridades (buscar on-demand)
    celebrity_following = get_celebrity_following(user_id)
    celebrity_posts = get_recent_posts_from_users(celebrity_following, limit)
    
    # Mesclar e rankear
    all_posts = merge_and_rank(cached_posts, celebrity_posts)
    
    return all_posts[:limit]
```

**Vantagens:**
- ✅ Melhor dos dois mundos
- ✅ Escala para diferentes tipos de usuários
- ✅ Otimizado para casos comuns

---

## 6. Schema de Banco de Dados

### PostgreSQL (Posts e Metadata)

#### Tabela: `posts`

```sql
CREATE TABLE posts (
    post_id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    content TEXT,
    media_urls TEXT[],
    visibility VARCHAR(20) DEFAULT 'public',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    
    INDEX idx_user_created (user_id, created_at DESC),
    INDEX idx_created (created_at DESC)
);
```

#### Tabela: `likes`

```sql
CREATE TABLE likes (
    post_id BIGINT,
    user_id BIGINT,
    created_at TIMESTAMP DEFAULT NOW(),
    
    PRIMARY KEY (post_id, user_id),
    INDEX idx_user_likes (user_id, created_at DESC)
);
```

#### Tabela: `comments`

```sql
CREATE TABLE comments (
    comment_id BIGSERIAL PRIMARY KEY,
    post_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    
    INDEX idx_post_comments (post_id, created_at DESC)
);
```

### Neo4j (Social Graph)

#### Relação: FOLLOWS

```cypher
// Criar relação de seguir
CREATE (u1:User {user_id: 123})-[:FOLLOWS {since: timestamp()}]->(u2:User {user_id: 456})

// Buscar seguidores
MATCH (follower:User)-[:FOLLOWS]->(user:User {user_id: 123})
RETURN follower

// Buscar quem o usuário segue
MATCH (user:User {user_id: 123})-[:FOLLOWS]->(following:User)
RETURN following

// Contar seguidores
MATCH (follower:User)-[:FOLLOWS]->(user:User {user_id: 123})
RETURN count(follower)
```

### Redis (Feed Cache)

**Estrutura:**
```redis
# Feed do usuário (lista de post_ids)
LPUSH feed:user_123 post_789
LPUSH feed:user_123 post_788
LPUSH feed:user_123 post_787
LTRIM feed:user_123 0 999  # Manter apenas últimos 1000

# Cache de post completo
SETEX post:789 3600 '{"post_id": 789, "content": "...", "user_id": 456}'

# Contador de likes
INCR post:789:likes_count
```

---

## 7. Feed Ranking (Algoritmo de Relevância)

### Feed Cronológico vs Algorítmico

| Aspecto | Cronológico | Algorítmico |
|---------|-------------|-------------|
| **Ordem** | Tempo de publicação | Relevância prevista |
| **Complexidade** | ✅ Simples | ❌ Complexo (ML) |
| **Engajamento** | ⚠️ Médio | ✅ Alto |
| **Transparência** | ✅ Claro | ❌ "Caixa preta" |
| **Exemplos** | Twitter (original) | Facebook, Instagram |

### Algoritmo de Ranking Simples

**Score de Relevância:**
```python
def calculate_post_score(post, user):
    score = 0
    
    # 1. Recência (posts mais novos = maior score)
    age_hours = (now() - post.created_at).hours
    recency_score = 1 / (age_hours + 1)
    score += recency_score * 10
    
    # 2. Engajamento (likes, comentários, compartilhamentos)
    engagement_score = (
        post.likes_count * 1 +
        post.comments_count * 2 +
        post.shares_count * 3
    )
    score += engagement_score * 0.1
    
    # 3. Afinidade com autor
    # Usuário interage muito com este autor?
    affinity = get_user_affinity(user.id, post.user_id)
    score += affinity * 5
    
    # 4. Tipo de conteúdo
    if post.has_media:
        score += 2  # Fotos/vídeos têm prioridade
    
    return score
```

### Machine Learning Approach (Avançado)

**Features:**
```python
features = {
    # Post features
    'post_age_hours': 2,
    'likes_count': 42,
    'comments_count': 5,
    'has_image': 1,
    'has_video': 0,
    'content_length': 150,
    
    # User-Post features
    'user_affinity_with_author': 0.8,
    'user_liked_similar_posts': 1,
    'user_follows_author': 1,
    
    # User features
    'user_avg_session_time': 15,  # minutos
    'user_engagement_rate': 0.3,
    
    # Contextual features
    'time_of_day': 14,  # 14h
    'day_of_week': 2,   # Terça
}

# Modelo prevê probabilidade de engajamento
engagement_probability = ml_model.predict(features)
```

**Modelo:** Gradient Boosting (XGBoost) ou Neural Network

**Treinamento:**
- **Label**: Usuário interagiu com o post? (1 = sim, 0 = não)
- **Dataset**: Histórico de impressões e interações
- **Retreinamento**: Diário ou semanal

---

## 8. Paginação e Infinite Scroll

### Cursor-based Pagination

**Por que não Offset-based?**
```sql
-- ❌ Offset-based (RUIM para feeds grandes)
SELECT * FROM posts ORDER BY created_at DESC LIMIT 20 OFFSET 1000;
-- Problema: Lento para offsets grandes, inconsistente se novos posts são adicionados
```

**✅ Cursor-based:**
```sql
-- Primeira página
SELECT * FROM posts 
WHERE created_at < NOW()
ORDER BY created_at DESC 
LIMIT 20;

-- Próxima página (cursor = created_at do último post)
SELECT * FROM posts 
WHERE created_at < '2026-02-11T13:00:00Z'
ORDER BY created_at DESC 
LIMIT 20;
```

**Implementação:**
```python
def get_feed(user_id, cursor=None, limit=20):
    if cursor:
        # Decodificar cursor
        cursor_data = decode_cursor(cursor)
        last_post_time = cursor_data['created_at']
        
        posts = redis.zrangebyscore(
            f"feed:{user_id}",
            '-inf',
            last_post_time,
            start=0,
            num=limit
        )
    else:
        # Primeira página
        posts = redis.zrevrange(f"feed:{user_id}", 0, limit-1)
    
    # Criar cursor para próxima página
    if len(posts) == limit:
        next_cursor = encode_cursor({
            'created_at': posts[-1].created_at
        })
    else:
        next_cursor = None
    
    return {
        'posts': posts,
        'next_cursor': next_cursor,
        'has_more': next_cursor is not None
    }
```

---

## 9. Cache Strategy

### Multi-Layer Caching

```mermaid
flowchart LR
    User --> L1[L1: Browser Cache<br/>5 min]
    L1 --> L2[L2: CDN Cache<br/>1 min]
    L2 --> L3[L3: Redis Cache<br/>10 min]
    L3 --> DB[(Database)]
```

### Redis Cache Structure

**1. Feed Cache (Sorted Set):**
```redis
# Sorted set: score = timestamp
ZADD feed:user_123 1707661200 post_789
ZADD feed:user_123 1707661100 post_788
ZADD feed:user_123 1707661000 post_787

# Buscar últimos 20 posts
ZREVRANGE feed:user_123 0 19 WITHSCORES
```

**2. Post Cache (Hash):**
```redis
HSET post:789 user_id 456
HSET post:789 content "Olá mundo!"
HSET post:789 created_at "2026-02-11T13:40:00Z"
HSET post:789 likes_count 42

EXPIRE post:789 600  # 10 minutos
```

**3. User Profile Cache:**
```redis
SETEX user:456 3600 '{"username": "joao", "avatar_url": "..."}'
```

### Cache Invalidation

**Quando invalidar:**
1. Usuário cria novo post → Invalidar feed de seguidores
2. Post é deletado → Invalidar feed de todos
3. Usuário segue alguém → Invalidar seu feed
4. Post recebe like → Atualizar contador (não invalidar)

**Estratégia:**
```python
def on_post_created(post_id, user_id):
    # Invalidar feed de seguidores (fan-out on write)
    followers = get_followers(user_id)
    for follower_id in followers:
        redis.delete(f"feed:{follower_id}")

def on_post_liked(post_id):
    # Apenas incrementar contador (não invalidar feed)
    redis.hincrby(f"post:{post_id}", "likes_count", 1)
```

---

## 10. Real-time Updates

### Polling vs WebSocket vs Server-Sent Events

**Opção 1: Short Polling**
```javascript
// Cliente faz request a cada 30 segundos
setInterval(() => {
  fetch('/api/v1/feed/new?since=' + lastPostId)
    .then(res => res.json())
    .then(newPosts => {
      if (newPosts.length > 0) {
        showNewPostsButton(newPosts.length);
      }
    });
}, 30000);
```

**Vantagens:** Simples  
**Desvantagens:** Desperdício de recursos, latência

**Opção 2: WebSocket**
```javascript
const ws = new WebSocket('wss://api.example.com/feed/updates');

ws.onmessage = (event) => {
  const update = JSON.parse(event.data);
  if (update.type === 'new_post') {
    showNewPostsButton(1);
  }
};
```

**Vantagens:** Real-time, bidirecional  
**Desvantagens:** Complexo, overhead de manter conexões

**✅ Opção 3: Server-Sent Events (SSE)**
```javascript
const eventSource = new EventSource('/api/v1/feed/stream');

eventSource.addEventListener('new_post', (event) => {
  const post = JSON.parse(event.data);
  showNewPostsButton(1);
});
```

**Vantagens:** Simples, unidirecional (suficiente para feed)  
**Desvantagens:** Apenas servidor → cliente

**Decisão:** SSE para notificações de novos posts, Polling como fallback

---

## 11. Escalabilidade

### Sharding de Posts

**Partition Key:** `user_id`

**Vantagens:**
- ✅ Todos os posts de um usuário na mesma shard
- ✅ Queries por usuário são rápidas

**Desvantagens:**
- ❌ Hot shards (celebridades)

**Solução para Hot Shards:**
- Usar **Consistent Hashing** com virtual nodes
- Replicar dados de celebridades em múltiplas shards

### Sharding de Feed Cache

**Partition Key:** `user_id`

**Distribuição:**
```python
def get_shard(user_id, num_shards=100):
    return hash(user_id) % num_shards

# Exemplo
shard = get_shard(123, 100)  # Shard 23
redis_client = redis_clients[shard]
feed = redis_client.zrevrange(f"feed:{user_id}", 0, 19)
```

### Database Replication

**Master-Slave:**
- **Master**: Escrita (criar posts, likes)
- **Slaves**: Leitura (buscar posts, feed)

**Proporção:** 1 Master : 5 Slaves (read-heavy workload)

---

## 12. Otimizações

### 1. Batch Processing

Processar fan-out em batches:
```python
def fanout_batch(post_id, followers):
    batch_size = 1000
    
    for i in range(0, len(followers), batch_size):
        batch = followers[i:i+batch_size]
        
        # Processar batch em paralelo
        with ThreadPoolExecutor(max_workers=10) as executor:
            executor.map(
                lambda fid: redis.lpush(f"feed:{fid}", post_id),
                batch
            )
```

### 2. Lazy Loading de Mídia

```javascript
// Carregar imagens apenas quando visíveis
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const img = entry.target;
      img.src = img.dataset.src;  // Lazy load
      observer.unobserve(img);
    }
  });
});

document.querySelectorAll('img[data-src]').forEach(img => {
  observer.observe(img);
});
```

### 3. Denormalization

Armazenar dados redundantes para evitar JOINs:
```sql
-- ❌ Normalizado (requer JOIN)
SELECT p.*, u.username, u.avatar_url
FROM posts p
JOIN users u ON p.user_id = u.user_id;

-- ✅ Denormalizado
CREATE TABLE posts (
    post_id BIGSERIAL PRIMARY KEY,
    user_id BIGINT,
    username VARCHAR(50),  -- Denormalizado
    avatar_url TEXT,       -- Denormalizado
    content TEXT,
    created_at TIMESTAMP
);
```

### 4. Precompute Aggregations

```python
# Background job (a cada 5 minutos)
def update_trending_posts():
    # Calcular posts com mais engajamento nas últimas 24h
    trending = db.query("""
        SELECT post_id, 
               (likes_count * 1 + comments_count * 2 + shares_count * 3) as score
        FROM posts
        WHERE created_at > NOW() - INTERVAL '24 hours'
        ORDER BY score DESC
        LIMIT 100
    """)
    
    redis.setex("trending_posts", 300, json.dumps(trending))
```

---

## 13. Segurança e Privacidade

### 1. Controle de Visibilidade

```python
def can_view_post(viewer_id, post):
    if post.visibility == 'public':
        return True
    elif post.visibility == 'friends':
        return is_friend(viewer_id, post.user_id)
    elif post.visibility == 'private':
        return viewer_id == post.user_id
    return False
```

### 2. Rate Limiting

```python
# Limitar criação de posts
@rate_limit(max_requests=10, window=3600)  # 10 posts/hora
def create_post(user_id, content):
    ...

# Limitar likes
@rate_limit(max_requests=100, window=60)  # 100 likes/minuto
def like_post(user_id, post_id):
    ...
```

### 3. Content Moderation

**Filtros Automáticos:**
```python
def moderate_content(content):
    # 1. Palavras proibidas
    if contains_profanity(content):
        return "REJECTED", "Conteúdo inapropriado"
    
    # 2. Spam detection
    if is_spam(content):
        return "REJECTED", "Spam detectado"
    
    # 3. ML-based moderation
    toxicity_score = ml_model.predict_toxicity(content)
    if toxicity_score > 0.8:
        return "FLAGGED", "Revisão manual necessária"
    
    return "APPROVED", None
```

---

## 14. Analytics e Métricas

### Métricas Chave

1. **Feed Load Time**
   - P50, P95, P99
   - Target: P95 < 500ms

2. **Post Creation Rate**
   - Posts/segundo
   - Monitorar picos

3. **Engagement Rate**
   - % de posts que recebem interação
   - Target: > 20%

4. **Cache Hit Rate**
   - % de requests servidas pelo cache
   - Target: > 90%

5. **Daily Active Users (DAU)**
   - Usuários únicos por dia

### Event Tracking

```python
# Rastrear impressões
def track_impression(user_id, post_id):
    kafka.send('impressions', {
        'user_id': user_id,
        'post_id': post_id,
        'timestamp': now()
    })

# Rastrear cliques
def track_click(user_id, post_id):
    kafka.send('clicks', {
        'user_id': user_id,
        'post_id': post_id,
        'timestamp': now()
    })
```

**Analytics Pipeline:**
```
Kafka → Spark Streaming → ClickHouse → Grafana
```

---

## 15. Trade-offs e Decisões

### 1. Fan-out on Write vs Read

| Aspecto | Fan-out on Write | Fan-out on Read |
|---------|------------------|-----------------|
| **Latência de escrita** | ❌ Alta | ✅ Baixa |
| **Latência de leitura** | ✅ Baixa | ❌ Alta |
| **Armazenamento** | ❌ Alto | ✅ Baixo |
| **Escalabilidade** | ❌ Limitada | ✅ Alta |

**Decisão:** Híbrido (write para usuários normais, read para celebridades)

### 2. Cronológico vs Algorítmico

| Aspecto | Cronológico | Algorítmico |
|---------|-------------|-------------|
| **Engajamento** | ⚠️ Médio | ✅ Alto |
| **Transparência** | ✅ Alta | ❌ Baixa |
| **Complexidade** | ✅ Simples | ❌ Complexo |

**Decisão:** Oferecer ambos (usuário escolhe)

### 3. SQL vs NoSQL

**Decisão:** 
- **PostgreSQL** para posts, likes, comments (ACID, relações)
- **Redis** para feed cache (performance)
- **Neo4j** para social graph (queries de grafo eficientes)

---

## 16. Perguntas Comuns em Entrevistas

### 1. "Como você lida com celebridades com milhões de seguidores?"

**Resposta:**
- Fan-out on read para celebridades
- Não escrever no feed de todos os seguidores
- Buscar posts de celebridades on-demand ao carregar feed

### 2. "Como você rankeia posts no feed?"

**Resposta:**
- Modelo de ML que prevê probabilidade de engajamento
- Features: recência, engajamento, afinidade usuário-autor
- Retreinamento periódico com dados de interações

### 3. "Como você garante que o feed é consistente entre dispositivos?"

**Resposta:**
- Feed é gerado server-side (não no cliente)
- Cache compartilhado (Redis)
- Cursor-based pagination para consistência

### 4. "Como você escala para 1 bilhão de usuários?"

**Resposta:**
- Sharding de banco de dados por user_id
- Cache distribuído (Redis Cluster)
- CDN para mídia
- Processamento assíncrono com Kafka

### 5. "Como você lida com posts deletados?"

**Resposta:**
- Soft delete (marcar como deletado, não remover)
- Invalidar cache de feeds que contêm o post
- Background job para limpeza permanente após 30 dias

---

## 17. Extensões e Melhorias

1. **Stories**: Conteúdo temporário (24h)
2. **Live Streaming**: Transmissões ao vivo
3. **Hashtags**: Busca e trending topics
4. **Mentions**: Notificar usuários mencionados
5. **Saved Posts**: Salvar posts para ver depois
6. **Mute/Block**: Silenciar ou bloquear usuários
7. **Ads**: Inserir anúncios no feed
8. **A/B Testing**: Testar diferentes algoritmos de ranking
9. **Personalized Notifications**: Notificações inteligentes
10. **Content Recommendations**: Sugerir conteúdo similar

---

## 18. Recursos Adicionais

### Artigos Técnicos

- [Facebook News Feed Architecture](https://engineering.fb.com/2013/03/20/core-data/tao-the-power-of-the-graph/)
- [Twitter Timeline Architecture](https://blog.twitter.com/engineering/en_us/topics/infrastructure/2017/the-infrastructure-behind-twitter-scale)
- [Instagram Feed Ranking](https://engineering.fb.com/2021/12/09/ml-applications/feed-ranking/)

### Papers

- [TAO: Facebook's Distributed Data Store for the Social Graph](https://www.usenix.org/system/files/conference/atc13/atc13-bronson.pdf)
- [Scaling Memcache at Facebook](https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf)

---

## Conclusão

O design de um **News Feed** é extremamente complexo e cobre:

✅ **Fan-out strategies** (write vs read)  
✅ **Ranking algorithms** com Machine Learning  
✅ **Caching** em múltiplas camadas  
✅ **Social graph** com Neo4j  
✅ **Real-time updates** com SSE/WebSocket  
✅ **Scalability** para bilhões de usuários  

Este é um dos designs mais pedidos em entrevistas de:
- **Meta** (Facebook, Instagram)
- **Twitter**
- **LinkedIn**
- **TikTok**
- **Pinterest**

**Próximo passo:** Pratique desenhar diferentes trade-offs (cronológico vs algorítmico, write vs read)! 🚀
