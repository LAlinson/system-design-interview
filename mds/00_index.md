# System Design Interview: Guia Completo

## 📚 Índice de Tutoriais

Bem-vindo ao guia completo dos **10 system designs mais pedidos em entrevistas técnicas**! Cada tutorial contém explicações detalhadas, diagramas, exemplos de código e perguntas comuns de entrevista.

---

## 🎯 Tutoriais Disponíveis

### 1. [URL Shortener (Encurtador de URLs)](./01_url_shortener.md)
**Nível:** ⭐⭐ Iniciante-Intermediário  
**Empresas:** bit.ly, TinyURL, Google (goo.gl)

**O que você vai aprender:**
- Geração de IDs únicos (Base62, Snowflake)
- Estratégias de hash e colisão
- Cache com Redis
- Analytics e click tracking

**Conceitos-chave:** Hashing, Base62 encoding, Distributed ID generation, Caching

---

### 2. [Chat System (WhatsApp/Slack)](./02_chat_system.md)
**Nível:** ⭐⭐⭐⭐ Avançado  
**Empresas:** Meta (WhatsApp), Slack, Discord, Telegram

**O que você vai aprender:**
- WebSocket para comunicação real-time
- Group chat (fan-out strategies)
- End-to-end encryption (Signal Protocol)
- Multi-device sync
- Read receipts e typing indicators

**Conceitos-chave:** WebSocket, Message queues (Kafka), Cassandra, E2E encryption

---

### 3. [News Feed / Timeline (Facebook/Twitter)](./03_news_feed.md)
**Nível:** ⭐⭐⭐⭐ Avançado  
**Empresas:** Meta (Facebook, Instagram), Twitter, LinkedIn

**O que você vai aprender:**
- Fan-out on write vs fan-out on read
- Algoritmos de ranking com ML
- Cache em múltiplas camadas
- Social graph com Neo4j
- Real-time updates (SSE, WebSocket)

**Conceitos-chave:** Fan-out strategies, ML ranking, Graph databases, Caching

---

### 4. [Rate Limiter](./04_rate_limiter.md)
**Nível:** ⭐⭐⭐ Intermediário-Avançado  
**Empresas:** Stripe, AWS, Cloudflare, Kong

**O que você vai aprender:**
- Token Bucket algorithm
- Leaky Bucket algorithm
- Sliding Window Counter
- Implementação distribuída com Redis
- Rate limiting por tier (free, pro, enterprise)

**Conceitos-chave:** Token bucket, Sliding window, Distributed systems, Redis

---

### 5. [Notification System](./05_notification_system.md)
**Nível:** ⭐⭐⭐ Intermediário-Avançado  
**Empresas:** Uber, Amazon, Slack, Airbnb

**O que você vai aprender:**
- Multi-channel delivery (push, email, SMS)
- Priority queues
- Template management com i18n
- User preferences e quiet hours
- Retry logic e dead letter queues
- Analytics de engajamento

**Conceitos-chave:** Multi-channel, Priority queues, FCM/APNs, SendGrid, Twilio

---

### 6. [Web Crawler (Google/Bing)](./06_web_crawler.md)
**Nível:** ⭐⭐⭐ Intermediário-Avançado  
**Empresas:** Google, Microsoft (Bing), Elastic

**O que você vai aprender:**
- URL Frontier (priority queue)
- Politeness policies (robots.txt, rate limiting)
- Deduplicação (Bloom filter, Simhash)
- DNS optimization
- Distributed crawling

**Conceitos-chave:** Bloom filter, Politeness, Distributed systems, Deduplication

---

### 7. [File Sharing System (Dropbox/Google Drive)](./07_file_sharing_system.md)
**Nível:** ⭐⭐⭐⭐ Avançado  
**Empresas:** Dropbox, Google (Drive), Microsoft (OneDrive), Box

**O que você vai aprender:**
- Chunking e block-level sync
- Deduplicação baseada em hash
- Conflict resolution
- Versionamento de arquivos
- Offline access
- Delta sync algorithm

**Conceitos-chave:** Chunking, Deduplication, Sync algorithms, Conflict resolution

---

### 8. [API Gateway](./08_api_gateway.md)
**Nível:** ⭐⭐⭐ Intermediário-Avançado  
**Empresas:** AWS, Kong, NGINX, Google (Apigee)

**O que você vai aprender:**
- Request routing
- Authentication/Authorization (JWT, API keys)
- Rate limiting integration
- Circuit breaker pattern
- Response caching
- Load balancing strategies
- Service discovery

**Conceitos-chave:** Reverse proxy, Circuit breaker, Service mesh, Middleware

---

### 9. [Booking System (Uber/Airbnb)](./09_booking_system.md)
**Nível:** ⭐⭐⭐⭐ Avançado  
**Empresas:** Uber, Lyft, Airbnb, OpenTable, DoorDash

**O que você vai aprender:**
- Geospatial indexing (Geohash, QuadTree)
- Real-time matching algorithms
- Double booking prevention
- Surge pricing (dynamic pricing)
- State machines (ride lifecycle)
- Real-time location tracking

**Conceitos-chave:** Geospatial, Matching algorithms, Distributed locks, State machines

---

### 10. [Recommendation System (Netflix/YouTube)](./10_recommendation_system.md)
**Nível:** ⭐⭐⭐⭐⭐ Muito Avançado  
**Empresas:** Netflix, YouTube, Amazon, Spotify, TikTok

**O que você vai aprender:**
- Collaborative filtering (user-based, item-based)
- Content-based filtering
- Matrix factorization (SVD)
- Deep learning (Neural CF)
- Two-tower model (candidate generation + ranking)
- Real-time personalization
- A/B testing
- Evaluation metrics (Precision@K, NDCG)

**Conceitos-chave:** ML algorithms, Embeddings, Matrix factorization, A/B testing

---

## 📊 Comparação de Complexidade

| System Design | Complexidade | Tempo Estimado | Conceitos Principais |
|---------------|--------------|----------------|---------------------|
| URL Shortener | ⭐⭐ | 45 min | Hashing, Caching |
| Rate Limiter | ⭐⭐⭐ | 45 min | Algorithms, Distributed systems |
| API Gateway | ⭐⭐⭐ | 45 min | Middleware, Routing |
| Notification System | ⭐⭐⭐ | 60 min | Multi-channel, Queues |
| Web Crawler | ⭐⭐⭐ | 60 min | Distributed systems, Deduplication |
| News Feed | ⭐⭐⭐⭐ | 60 min | Fan-out, ML ranking |
| Chat System | ⭐⭐⭐⭐ | 60 min | Real-time, WebSocket |
| File Sharing | ⭐⭐⭐⭐ | 60 min | Sync algorithms, Chunking |
| Booking System | ⭐⭐⭐⭐ | 60 min | Geospatial, Matching |
| Recommendation | ⭐⭐⭐⭐⭐ | 60 min | ML, Personalization |

---

## 🎓 Caminho de Estudo Recomendado

### Para Iniciantes
1. **URL Shortener** - Conceitos fundamentais
2. **Rate Limiter** - Algoritmos essenciais
3. **API Gateway** - Arquitetura de microserviços
4. **Notification System** - Sistemas distribuídos

### Para Intermediários
5. **Web Crawler** - Processamento em larga escala
6. **File Sharing** - Sync e consistência
7. **News Feed** - Fan-out e ranking

### Para Avançados
8. **Chat System** - Real-time communication
9. **Booking System** - Geospatial e matching
10. **Recommendation System** - Machine Learning

---

## 🔑 Conceitos Comuns em Todos os Designs

### Escalabilidade
- **Sharding**: Particionar dados por user_id, location, etc.
- **Replicação**: Master-slave, multi-region
- **Load Balancing**: Round-robin, least connections
- **Horizontal Scaling**: Stateless services

### Armazenamento
- **SQL**: PostgreSQL (ACID, relações)
- **NoSQL**: Cassandra (escrita rápida), MongoDB (flexível)
- **Cache**: Redis, Memcached
- **Object Storage**: S3, GCS
- **Graph DB**: Neo4j (social graphs)

### Comunicação
- **REST**: APIs síncronas
- **gRPC**: Alta performance
- **Message Queues**: Kafka, RabbitMQ (async)
- **WebSocket**: Real-time bidirectional

### Observabilidade
- **Logging**: Structured logs, ELK stack
- **Metrics**: Prometheus, Grafana
- **Tracing**: Jaeger, Zipkin
- **Alerting**: PagerDuty, Opsgenie

---

## 💡 Dicas para Entrevistas

### Estrutura de Resposta (45-60 min)

**1. Clarificar Requisitos (5 min)**
- Requisitos funcionais
- Requisitos não-funcionais
- Estimativas de escala

**2. Design de Alto Nível (10 min)**
- Diagrama de arquitetura
- Componentes principais
- Fluxo de dados

**3. Design Detalhado (20 min)**
- API design
- Schema de banco de dados
- Algoritmos chave
- Trade-offs

**4. Escalabilidade e Otimizações (10 min)**
- Bottlenecks
- Sharding, caching
- Monitoramento

**5. Perguntas e Discussão (5 min)**

### Perguntas Essenciais para Fazer

1. **Escala**: Quantos usuários? Requisições/segundo?
2. **Latência**: Qual latência aceitável?
3. **Consistência**: Strong vs eventual consistency?
4. **Disponibilidade**: Qual uptime necessário?
5. **Durabilidade**: Dados podem ser perdidos?

### Red Flags para Evitar

- ❌ Não fazer perguntas de clarificação
- ❌ Pular direto para implementação
- ❌ Ignorar trade-offs
- ❌ Não considerar escalabilidade
- ❌ Não mencionar monitoramento

---

## 📖 Recursos Adicionais

### Livros Recomendados
- **System Design Interview** - Alex Xu (Volumes 1 e 2)
- **Designing Data-Intensive Applications** - Martin Kleppmann
- **Building Microservices** - Sam Newman

### Cursos Online
- [Grokking the System Design Interview](https://www.educative.io/courses/grokking-the-system-design-interview)
- [System Design Primer (GitHub)](https://github.com/donnemartin/system-design-primer)

### Blogs de Engenharia
- [Netflix Tech Blog](https://netflixtechblog.com/)
- [Uber Engineering](https://eng.uber.com/)
- [Facebook Engineering](https://engineering.fb.com/)
- [AWS Architecture Blog](https://aws.amazon.com/blogs/architecture/)

---

## 🚀 Próximos Passos

1. **Escolha um tutorial** baseado no seu nível
2. **Leia atentamente** e faça anotações
3. **Pratique desenhando** no quadro branco
4. **Implemente** partes do sistema (opcional)
5. **Revise** conceitos-chave regularmente
6. **Mock interviews** com colegas

---

## ✅ Checklist de Preparação

- [ ] Li todos os 10 tutoriais
- [ ] Pratiquei desenhar cada sistema no quadro
- [ ] Entendo os trade-offs de cada design
- [ ] Consigo explicar algoritmos principais
- [ ] Revisei conceitos de escalabilidade
- [ ] Pratiquei estimativas de capacidade
- [ ] Fiz mock interviews
- [ ] Revisei perguntas comuns

---

**Boa sorte nas suas entrevistas! 🎯**

Se tiver dúvidas ou sugestões, sinta-se à vontade para contribuir ou abrir issues.

---

*Última atualização: Fevereiro 2026*
