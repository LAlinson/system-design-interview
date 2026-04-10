# Guia Completo: System Design Interview - Kavak

## 📋 Sobre a Kavak

### Contexto do Negócio
- **Maior plataforma de e-commerce de carros usados da América Latina**
- Opera no México, Brasil, Argentina, Chile, Colômbia e Peru
- Modelo de negócio: compra, recondicionamento e venda de carros usados
- Garantia de qualidade, financiamento e serviços pós-venda

### Desafios Técnicos Típicos
- **Alta escala**: milhares de transações diárias em múltiplos países
- **Inventário dinâmico**: gestão de estoque em tempo real
- **Múltiplos stakeholders**: compradores, vendedores, inspetores, mecânicos
- **Integrações complexas**: financiamento, seguros, logística
- **Confiabilidade crítica**: transações de alto valor

---

## 🎯 Estrutura da Entrevista

### Framework RADIO (Recomendado)
1. **Requirements** - Requisitos funcionais e não-funcionais
2. **Architecture** - Diagrama de alto nível
3. **Data Model** - Esquema de dados
4. **Interface** - APIs e contratos
5. **Optimizations** - Escalabilidade e performance

### Tempo Típico (45-60 min)
- 5-10 min: Clarificação de requisitos
- 15-20 min: Design de alto nível
- 10-15 min: Deep dive em componentes críticos
- 5-10 min: Trade-offs e otimizações
- 5 min: Perguntas e discussão

---

## 💡 Possíveis Temas de System Design

### 1. Sistema de Inventário de Veículos
**Complexidade**: Alta

**Requisitos Funcionais**:
- Adicionar/remover veículos do inventário
- Busca e filtros avançados (marca, modelo, ano, preço, localização)
- Reserva temporária de veículos
- Sincronização multi-região

**Requisitos Não-Funcionais**:
- Disponibilidade: 99.9%
- Latência: < 200ms para buscas
- Consistência eventual aceitável
- Suporte a 10k+ veículos por país

**Componentes Chave**:
```
┌─────────────┐
│   CDN/Edge  │
└──────┬──────┘
       │
┌──────▼──────────┐
│  Load Balancer  │
└──────┬──────────┘
       │
┌──────▼──────────┐      ┌──────────────┐
│  API Gateway    │◄─────┤  Auth Service│
└──────┬──────────┘      └──────────────┘
       │
       ├─────────────────┬──────────────┬─────────────┐
       │                 │              │             │
┌──────▼──────┐   ┌─────▼─────┐  ┌────▼─────┐ ┌────▼─────┐
│Search Service│   │Inventory  │  │Reservation│ │Analytics │
│(Elasticsearch)│   │  Service  │  │  Service  │ │ Service  │
└──────┬──────┘   └─────┬─────┘  └────┬─────┘ └────┬─────┘
       │                 │              │             │
       └─────────────────┴──────────────┴─────────────┘
                         │
                  ┌──────▼──────┐
                  │  PostgreSQL │
                  │  (Primary)  │
                  └──────┬──────┘
                         │
                  ┌──────▼──────┐
                  │Read Replicas│
                  └─────────────┘
```

**Explicação Detalhada dos Componentes**:

#### 1. **CDN/Edge** (Content Delivery Network)
- **O que faz**: Distribui conteúdo estático (imagens de carros, CSS, JS) geograficamente
- **Por que usar**: Reduz latência servindo assets do servidor mais próximo do usuário
- **Exemplo**: CloudFront (AWS), CloudFlare, Akamai
- **Benefício**: Imagens de carros carregam em <100ms vs 2-3s sem CDN

#### 2. **Load Balancer**
- **O que faz**: Distribui requisições entre múltiplas instâncias dos serviços
- **Algoritmos**: Round-robin, Least connections, IP hash
- **Health checks**: Remove servidores com problemas da rotação
- **Exemplo**: AWS ALB, NGINX, HAProxy
- **Benefício**: Se um servidor cai, outros continuam atendendo

#### 3. **API Gateway**
- **O que faz**: Ponto de entrada único para todas as requisições
- **Responsabilidades**:
  - Roteamento de requisições para serviços corretos
  - Rate limiting (ex: 100 req/min por usuário)
  - Request/response transformation
  - SSL termination
  - **Centraliza cross-cutting concerns** (autenticação, logging, CORS)
- **Exemplo**: Kong, AWS API Gateway, Apigee

#### 4. **Auth Service** (Serviço de Autenticação)
- **O que faz**: Valida tokens JWT, gerencia sessões
- **Fluxo**: API Gateway valida token antes de rotear
- **Estratégia**: JWT stateless + blacklist Redis para logout
- **Benefício**: Segurança centralizada, fácil de auditar

#### 5. **Search Service** (Elasticsearch)
- **O que faz**: Busca full-text e filtros complexos
- **Por que não PostgreSQL**: 
  - Elasticsearch é otimizado para buscas textuais
  - Suporta fuzzy search ("Toyot" encontra "Toyota")
  - Faceted search (filtros com contadores)
  - Geo-queries eficientes
- **Dados**: Cópia denormalizada dos veículos para busca rápida
- **Sincronização**: CDC (Change Data Capture) do PostgreSQL

#### 6. **Inventory Service**
- **O que faz**: CRUD de veículos, gestão de status
- **Operações**:
  - Adicionar veículo ao inventário
  - Atualizar status (disponível → reservado → vendido)
  - Remover veículos vendidos
- **Banco**: PostgreSQL (transações ACID necessárias)
- **Cache**: Redis para veículos mais visualizados

#### 7. **Reservation Service**
- **O que faz**: Reserva temporária de veículos
- **Desafio**: Evitar double-booking (2 pessoas reservando o mesmo carro)
- **Solução**: 
  - Distributed lock (Redis)
  - Transações com isolation level SERIALIZABLE
  - Reservas expiram em 15 minutos
- **Comunicação com Inventory**: Saga Pattern (REST síncrono com rollback)

#### 8. **Analytics Service**
- **O que faz**: Coleta métricas de uso
- **Dados**:
  - Buscas mais comuns
  - Veículos mais visualizados
  - Taxa de conversão por região
- **Banco**: Time-series DB (InfluxDB, TimescaleDB)

#### 9. **PostgreSQL (Primary)**
- **Por que uma base apenas?** 
  - **Simplicidade**: Mais fácil de gerenciar inicialmente
  - **Transações**: ACID garantido dentro de uma base
  - **Custo**: Menos infraestrutura
  
- **Quando usar múltiplas bases?**
  - **Escala**: Quando uma base não aguenta (>10k writes/sec)
  - **Isolamento**: Separar domínios críticos (pagamentos vs inventário)
  - **Compliance**: Dados sensíveis em base separada
  - **Multi-tenancy**: Uma base por país/região

#### 10. **Read Replicas**
- **O que são**: Cópias read-only do banco primário
- **Sincronização**: Assíncrona (eventual consistency)
- **Uso**: 
  - Relatórios pesados
  - Analytics
  - Buscas que toleram dados levemente desatualizados
- **Benefício**: Desafoga o banco primário (80% das queries são leituras)

**Trade-offs Importantes**:
- **Consistência vs Disponibilidade**: Usar eventual consistency para leituras
- **SQL vs NoSQL**: PostgreSQL para transações, Elasticsearch para buscas
- **Cache Strategy**: Redis para hot inventory, TTL de 5 minutos
- **Uma base vs Múltiplas**: Começar simples, particionar quando necessário

---

### 2. Sistema de Agendamento de Inspeções
**Complexidade**: Média-Alta

**Requisitos Funcionais**:
- Agendar inspeção de veículo
- Atribuir inspetores disponíveis
- Notificações em tempo real
- Reagendamento e cancelamento
- Gestão de rotas para inspetores

**Requisitos Não-Funcionais**:
- Evitar double-booking
- Otimização de rotas
- Notificações em < 5 segundos
- Suporte a 1000+ agendamentos/dia por região

**Componentes Chave**:
- **Scheduling Service**: Lógica de agendamento
- **Availability Service**: Gestão de slots dos inspetores
- **Notification Service**: SMS, Push, Email
- **Route Optimization**: Algoritmo de otimização de rotas
- **Calendar Service**: Integração com calendários

**Desafios**:
- Race conditions em reservas simultâneas
- Otimização de rotas em tempo real
- Cancelamentos de última hora

---

### 3. Sistema de Precificação Dinâmica
**Complexidade**: Alta

**Requisitos Funcionais**:
- Calcular preço baseado em múltiplos fatores
- Ajustar preços dinamicamente
- Histórico de preços
- Alertas de mudança de preço

**Fatores de Precificação**:
- Condição do veículo (inspeção)
- Demanda de mercado
- Tempo no inventário
- Preços de competidores
- Sazonalidade
- Localização

**Componentes Chave**:
- **Pricing Engine**: ML model para precificação
- **Market Data Service**: Dados de mercado
- **Competitor Scraper**: Preços da concorrência
- **Demand Predictor**: Previsão de demanda
- **Price History DB**: Time-series database

---

### 4. Sistema de Pagamentos e Financiamento
**Complexidade**: Muito Alta

**Requisitos Funcionais**:
- Processar pagamentos (PIX, cartão, boleto)
- Simulação de financiamento
- Aprovação de crédito
- Gestão de parcelas
- Conciliação bancária

**Requisitos Não-Funcionais**:
- Segurança PCI-DSS
- Transações ACID
- Auditoria completa
- Disponibilidade 99.99%

**Componentes Chave**:
- **Payment Gateway**: Integração com processadores
- **Credit Scoring Service**: Análise de crédito
- **Loan Management**: Gestão de empréstimos
- **Reconciliation Service**: Conciliação
- **Fraud Detection**: Detecção de fraude

---

## 🔧 Conceitos Técnicos Essenciais

### Escalabilidade
- **Horizontal Scaling**: Adicionar mais servidores
- **Database Sharding**: Por região geográfica
- **Caching**: Redis para dados frequentes
- **CDN**: Imagens e assets estáticos
- **Async Processing**: Filas para operações pesadas

### Resiliência
- **Circuit Breaker**: Falhas em cascata
- **Retry with Exponential Backoff**: Tentativas inteligentes
- **Rate Limiting**: Proteção contra abuso
- **Health Checks**: Monitoramento contínuo
- **Graceful Degradation**: Funcionalidade reduzida

### Consistência de Dados
- **Event Sourcing**: Histórico completo de mudanças
- **CQRS**: Separação de leitura/escrita
- **Saga Pattern**: Transações distribuídas
- **Two-Phase Commit**: Consistência forte quando necessário

### Observabilidade
- **Logging**: Structured logs (JSON)
- **Metrics**: Prometheus + Grafana
- **Tracing**: Jaeger/OpenTelemetry
- **Alerting**: PagerDuty/Opsgenie

---

## 🏗️ Padrões de Comunicação entre Serviços

### 1. **REST Síncrono**
```
Reservation → GET /vehicles/abc → Inventory
Reservation → PATCH /vehicles/abc → Inventory
```
- ✅ Simples de implementar
- ❌ Acoplamento forte

### 2. **Event-Driven Assíncrono**
```
Service → Kafka/RabbitMQ → Service
```
- ✅ Desacoplamento
- ❌ Eventual consistency

### 3. **Saga Pattern** (Recomendado para operações críticas)
```
1. Cria reserva (PENDING)
2. Atualiza inventário (RESERVED)
3. Processa pagamento
4. Se falha → Rollback automático
```
- ✅ Garantia de consistência
- ✅ Rollback automático
- ❌ Mais complexo

---

## 📊 Perguntas Comuns e Como Responder

### "Como você lidaria com picos de tráfego?"
✅ **Boa Resposta**:
- Auto-scaling baseado em métricas (CPU, requests/sec)
- Cache agressivo para dados estáticos
- Rate limiting por usuário/IP
- Queue-based processing para operações não-críticas
- CDN para assets
- Database read replicas

### "Como garantir consistência em um sistema distribuído?"
✅ **Boa Resposta**:
- Identificar onde consistência forte é necessária (pagamentos)
- Usar eventual consistency onde aceitável (inventário)
- Event sourcing para auditoria
- Idempotency em todas as operações
- Distributed transactions com Saga pattern

### "Como você monitora a saúde do sistema?"
✅ **Boa Resposta**:
- **Golden Signals**: Latency, Traffic, Errors, Saturation
- Dashboards em tempo real
- Alertas baseados em SLOs
- Distributed tracing para debug
- Synthetic monitoring

### "Load Balancer vs API Gateway - qual a diferença?"
✅ **Boa Resposta**:
- **Load Balancer**: Camada de rede, distribui tráfego entre instâncias do API Gateway
- **API Gateway**: Camada de aplicação, roteia para serviços corretos, centraliza cross-cutting concerns
- Em produção, uso ambos para alta disponibilidade

### "Como gerenciar sessões de usuários?"
✅ **Boa Resposta**:
- JWT stateless para performance
- Blacklist no Redis para logout/revogação
- Operações críticas verificam blacklist
- Trade-off: 99% stateless (rápido), 1% verifica Redis (seguro)

---

## 🎓 Checklist de Preparação

### Antes da Entrevista
- [ ] Revisar arquitetura de sistemas de e-commerce
- [ ] Estudar padrões de microservices
- [ ] Praticar desenhar diagramas rapidamente
- [ ] Revisar trade-offs de bancos de dados
- [ ] Estudar estratégias de cache
- [ ] Entender conceitos de distributed systems
- [ ] Revisar cross-cutting concerns

### Durante a Entrevista
- [ ] Fazer perguntas clarificadoras (5-10 min)
- [ ] Estimar escala (usuários, requests, dados)
- [ ] Começar com high-level design
- [ ] Identificar gargalos
- [ ] Discutir trade-offs explicitamente
- [ ] Pensar em casos extremos
- [ ] Mencionar monitoramento e observabilidade

### Perguntas para Fazer ao Entrevistador
1. "Qual é a escala esperada? (usuários, transações/dia)"
2. "Quais são os requisitos de latência?"
3. "Precisamos de consistência forte ou eventual é aceitável?"
4. "Há restrições de tecnologia ou preferências?"
5. "Quais são os casos de uso mais críticos?"
6. "Como priorizamos entre disponibilidade e consistência?"

---

## 🚀 Dicas Específicas para Kavak

### Entenda o Domínio
- Marketplace de dois lados (compradores e vendedores)
- Transações de alto valor (confiança é crítica)
- Operação física (inspeções, entregas)
- Multi-país (i18n, múltiplas moedas)

### Destaque Experiências Relevantes
- Sistemas de alta escala
- E-commerce ou marketplaces
- Integrações com terceiros
- Processamento de pagamentos
- Sistemas de inventário

### Vocabulário Técnico
- **Throughput**: vazão, capacidade
- **Latency**: latência
- **Bottleneck**: gargalo
- **Trade-off**: compromisso
- **Sharding**: particionamento
- **Replication**: replicação
- **Eventual consistency**: consistência eventual
- **Cross-cutting concerns**: funcionalidades que atravessam múltiplos serviços

---

## 📚 Recursos Adicionais

### Livros
- "Designing Data-Intensive Applications" - Martin Kleppmann
- "System Design Interview" - Alex Xu (Volumes 1 e 2)

### Prática
- [Excalidraw](https://excalidraw.com/) - Para desenhar diagramas
- [LeetCode System Design](https://leetcode.com/discuss/interview-question/system-design/)
- [System Design Primer](https://github.com/donnemartin/system-design-primer)

### Tópicos para Revisar
- CAP Theorem
- Database indexing
- Load balancing algorithms
- Consistent hashing
- Message queues (RabbitMQ, Kafka)
- Microservices patterns

---

## ✨ Exemplo de Resposta Completa

### Problema: "Design um sistema de busca de veículos para Kavak"

**1. Requisitos (5 min)**
- Funcional: busca por marca, modelo, ano, preço, localização, filtros múltiplos
- Não-funcional: <200ms latência, 10k buscas/min, 99.9% disponibilidade
- Escala: 50k veículos, 1M usuários ativos/mês

**2. High-Level Design (10 min)**
```
User → CDN → Load Balancer → API Gateway → Search Service → Elasticsearch
                                    ↓
                            Inventory Service → PostgreSQL
                                    ↓
                              Cache (Redis)
```

**3. Componentes Detalhados (15 min)**
- **Elasticsearch**: Full-text search, faceted search, geo-queries
- **PostgreSQL**: Source of truth para inventário
- **Redis**: Cache de buscas populares (TTL 5 min)
- **CDC (Change Data Capture)**: Sync PostgreSQL → Elasticsearch

**4. Data Model**
```json
{
  "vehicle_id": "uuid",
  "make": "Toyota",
  "model": "Corolla",
  "year": 2020,
  "price": 75000,
  "location": {"lat": -23.5, "lon": -46.6},
  "features": ["automatic", "leather"],
  "status": "available",
  "indexed_at": "2026-02-09T10:00:00Z"
}
```

**5. Otimizações (10 min)**
- Autocomplete com n-grams
- Faceted navigation para filtros
- Geo-spatial indexing
- Query result caching
- Pagination eficiente (search_after)

**6. Trade-offs**
- Elasticsearch vs Algolia: Mais controle vs facilidade
- Sync vs Async indexing: Consistência vs performance
- Normalized vs Denormalized: Joins vs storage

---

## 🎯 Boa Sorte!

Lembre-se:
- **Comunique seu raciocínio** em voz alta
- **Não tenha medo de perguntar**
- **Discuta trade-offs** explicitamente
- **Pense em escala** desde o início
- **Seja honesto** sobre o que não sabe

A entrevista é uma **conversa colaborativa**, não um teste de conhecimento decorado. Mostre como você pensa, não apenas o que você sabe!
