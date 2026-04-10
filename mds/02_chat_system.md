# System Design: Chat System (WhatsApp/Slack)

## 1. Introdução e Contexto

### O que é um Chat System?

Um **Chat System** (sistema de mensagens) é uma aplicação que permite comunicação em tempo real entre usuários através de mensagens de texto, áudio, vídeo e arquivos. É um dos sistemas mais desafiadores de escalar devido à necessidade de baixa latência e alta disponibilidade.

### Casos de Uso Reais

- **Mensagens 1-on-1**: Conversas privadas entre dois usuários
- **Group Chat**: Conversas em grupo (família, trabalho, comunidades)
- **Canais**: Broadcast para muitos usuários (Telegram channels)
- **Chamadas de Voz/Vídeo**: Comunicação em tempo real
- **Compartilhamento de Mídia**: Fotos, vídeos, documentos
- **Status/Stories**: Conteúdo temporário (24h)
- **Bots**: Automação e integração com serviços

### Exemplos de Empresas

- **WhatsApp**: 2+ bilhões de usuários, 100+ bilhões de mensagens/dia
- **Slack**: Foco em comunicação empresarial, integrações
- **Telegram**: Foco em privacidade, canais grandes
- **Discord**: Foco em comunidades e gaming
- **Signal**: Foco máximo em privacidade e criptografia

---

## 2. Requisitos Funcionais e Não-Funcionais

### Requisitos Funcionais

1. **Mensagens 1-on-1**
   - Enviar e receber mensagens de texto
   - Suporte a emojis e formatação

2. **Group Chat**
   - Criar grupos (até 256 membros como WhatsApp)
   - Adicionar/remover membros
   - Administradores de grupo

3. **Status de Mensagem**
   - Enviada (1 check)
   - Entregue (2 checks)
   - Lida (2 checks azuis)

4. **Indicadores de Presença**
   - Online/Offline
   - "Digitando..." (typing indicator)
   - Última vez visto

5. **Histórico de Mensagens**
   - Armazenar mensagens permanentemente
   - Busca no histórico
   - Sincronização entre dispositivos

6. **Compartilhamento de Mídia**
   - Fotos, vídeos, documentos
   - Compressão automática
   - Preview de links

7. **Notificações Push**
   - Notificar usuários offline
   - Badge count de mensagens não lidas

8. **Criptografia End-to-End (Opcional)**
   - Mensagens criptografadas no cliente
   - Servidor não pode ler conteúdo

### Requisitos Não-Funcionais

1. **Baixa Latência**: Mensagens entregues em < 200ms
2. **Alta Disponibilidade**: 99.99% uptime
3. **Escalabilidade**: Suportar milhões de usuários simultâneos
4. **Consistência**: Ordem de mensagens preservada
5. **Durabilidade**: Mensagens não podem ser perdidas
6. **Segurança**: Autenticação, autorização, criptografia

### Estimativas de Escala

**Suposições (escala WhatsApp):**
- 2 bilhões de usuários totais
- 500 milhões de usuários ativos diários (DAU)
- 100 bilhões de mensagens por dia
- Média de 100 bytes por mensagem
- 50% dos usuários online simultaneamente

**Cálculos:**

**Mensagens por Segundo:**
```
100B mensagens/dia ÷ 86,400 segundos ≈ 1.15 milhões de mensagens/segundo
Pico (3x): 3.5 milhões de mensagens/segundo
```

**Conexões Simultâneas:**
```
500M DAU × 50% online = 250 milhões de conexões WebSocket simultâneas
```

**Armazenamento (5 anos):**
```
100B mensagens/dia × 365 dias × 5 anos = 182.5 trilhões de mensagens
182.5T × 100 bytes = 18.25 PB (Petabytes)
```

**Bandwidth:**
```
Entrada: 1.15M msgs/s × 100 bytes = 115 MB/s
Saída: 1.15M msgs/s × 100 bytes × 2 (sender + receiver) = 230 MB/s
```

---

## 3. API Design

### REST API Endpoints

#### 1. Enviar Mensagem

```http
POST /api/v1/messages
Authorization: Bearer <token>
Content-Type: application/json

{
  "recipient_id": "user_456",
  "content": "Olá, tudo bem?",
  "type": "text",
  "reply_to": "msg_123"  // opcional
}
```

**Resposta:**
```json
{
  "message_id": "msg_789",
  "sender_id": "user_123",
  "recipient_id": "user_456",
  "content": "Olá, tudo bem?",
  "timestamp": "2026-02-11T13:40:00Z",
  "status": "sent"
}
```

#### 2. Obter Histórico de Mensagens

```http
GET /api/v1/conversations/{user_id}/messages?limit=50&before=msg_789
Authorization: Bearer <token>
```

**Resposta:**
```json
{
  "messages": [
    {
      "message_id": "msg_788",
      "sender_id": "user_456",
      "content": "Oi!",
      "timestamp": "2026-02-11T13:39:00Z",
      "status": "read"
    },
    ...
  ],
  "has_more": true,
  "next_cursor": "msg_750"
}
```

#### 3. Criar Grupo

```http
POST /api/v1/groups
Authorization: Bearer <token>

{
  "name": "Família",
  "members": ["user_456", "user_789"],
  "avatar_url": "https://..."
}
```

#### 4. Atualizar Status de Leitura

```http
PUT /api/v1/messages/{message_id}/read
Authorization: Bearer <token>
```

### WebSocket API

#### Conexão

```javascript
const ws = new WebSocket('wss://chat.example.com/ws?token=<jwt>');

ws.onopen = () => {
  console.log('Connected');
};

ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  handleMessage(message);
};
```

#### Eventos do Servidor → Cliente

```json
// Nova mensagem
{
  "type": "message.new",
  "data": {
    "message_id": "msg_789",
    "sender_id": "user_456",
    "content": "Olá!",
    "timestamp": "2026-02-11T13:40:00Z"
  }
}

// Mensagem lida
{
  "type": "message.read",
  "data": {
    "message_id": "msg_789",
    "read_by": "user_123",
    "read_at": "2026-02-11T13:41:00Z"
  }
}

// Usuário digitando
{
  "type": "user.typing",
  "data": {
    "user_id": "user_456",
    "conversation_id": "conv_123"
  }
}

// Presença
{
  "type": "user.presence",
  "data": {
    "user_id": "user_456",
    "status": "online",
    "last_seen": "2026-02-11T13:40:00Z"
  }
}
```

---

## 4. Arquitetura de Alto Nível

```mermaid
flowchart TB
    subgraph Clients["Clientes"]
        Mobile[Mobile Apps<br/>iOS/Android]
        Web[Web App]
        Desktop[Desktop App]
    end
    
    subgraph Gateway["API Gateway Layer"]
        LB[Load Balancer]
        API1[API Server 1]
        API2[API Server 2]
    end
    
    subgraph WebSocketLayer["WebSocket Layer"]
        WS1[WS Server 1<br/>Node.js]
        WS2[WS Server 2<br/>Node.js]
        WS3[WS Server N<br/>Node.js]
    end
    
    subgraph SessionStore["Session Store"]
        Redis[(Redis Cluster<br/>User → WS Server)]
    end
    
    subgraph MessageQueue["Message Queue"]
        Kafka[Kafka<br/>Message Broker]
    end
    
    subgraph Storage["Storage Layer"]
        Cassandra[(Cassandra<br/>Message Store)]
        S3[(S3<br/>Media Files)]
    end
    
    subgraph Cache["Cache Layer"]
        RedisCache[(Redis<br/>Recent Messages)]
    end
    
    subgraph Notification["Notification Service"]
        Push[Push Notification<br/>Service]
        FCM[FCM/APNs]
    end
    
    subgraph Presence["Presence Service"]
        PresenceService[Presence Tracker]
        PresenceDB[(Redis<br/>Online Users)]
    end
    
    Mobile & Web & Desktop --> LB
    LB --> API1 & API2
    LB --> WS1 & WS2 & WS3
    
    WS1 & WS2 & WS3 <--> Redis
    WS1 & WS2 & WS3 --> Kafka
    
    Kafka --> Cassandra
    Kafka --> Push
    Kafka --> PresenceService
    
    API1 & API2 --> RedisCache
    API1 & API2 --> Cassandra
    API1 & API2 --> S3
    
    RedisCache -.->|Cache miss| Cassandra
    
    Push --> FCM
    FCM --> Mobile
    
    PresenceService --> PresenceDB
```

### Componentes Principais

1. **WebSocket Servers**: Mantêm conexões persistentes com clientes
2. **Session Store (Redis)**: Mapeia usuários para servidores WebSocket
3. **Message Queue (Kafka)**: Desacopla recebimento e processamento de mensagens
4. **Message Store (Cassandra)**: Armazena mensagens permanentemente
5. **Cache (Redis)**: Cacheia mensagens recentes para acesso rápido
6. **Media Storage (S3)**: Armazena fotos, vídeos, arquivos
7. **Presence Service**: Rastreia status online/offline
8. **Push Notification Service**: Notifica usuários offline

---

## 4.1. Detalhamento de Cada Componente

### 1. WebSocket Servers (Node.js)

**Responsabilidades:**
- Manter conexões persistentes bidirecionais com clientes
- Receber mensagens dos clientes
- Enviar mensagens para clientes conectados
- Gerenciar heartbeats (keep-alive)
- Validar autenticação (JWT)

**Eventos que Recebe (do Cliente):**
- `message.send` - Enviar nova mensagem
- `message.read` - Marcar mensagem como lida
- `typing.start` / `typing.stop` - Indicador de digitação
- `ping` - Heartbeat para manter conexão viva

**Eventos que Envia (para o Cliente):**
- `message.new` - Nova mensagem recebida
- `message.delivered` - Confirmação de entrega
- `message.read` - Confirmação de leitura
- `user.typing` - Outro usuário está digitando
- `user.presence` - Mudança de status (online/offline)
- `pong` - Resposta ao heartbeat

**Conexões:**
- **→ Session Store (Redis)**: Registra sessão ao conectar, remove ao desconectar
- **→ Kafka**: Publica eventos de mensagens recebidas
- **← Kafka**: Consome eventos para entregar aos clientes
- **→ Presence Service**: Notifica mudanças de presença

**Processamento ao Conectar:**
1. Validar JWT do cliente
2. Armazenar conexão em memória
3. Registrar sessão no Redis (TTL 1 hora)
4. Publicar evento `user.online` no Kafka
5. Enviar mensagens pendentes ao cliente

**Processamento ao Receber Mensagem:**
1. Validar conteúdo da mensagem
2. Gerar `message_id` único (Snowflake)
3. Publicar no Kafka (tópico `messages.sent`)
4. Enviar ACK ao sender

**Processamento ao Desconectar:**
1. Remover conexão da memória
2. Remover sessão do Redis
3. Publicar evento `user.offline` no Kafka

**Escalabilidade:**
- Cada servidor: ~50K-100K conexões simultâneas
- Para 250M conexões: ~2,500-5,000 servidores
- Load balancer com sticky sessions (por user_id)

---

### 2. Session Store (Redis Cluster)

**Responsabilidades:**
- Mapear `user_id` → `ws_server_id` (roteamento)
- Armazenar estado de conexão
- TTL automático para sessões expiradas

**Estrutura de Dados:**
```
Key: user:{user_id}:session
Value: {"ws_server":"ws-5", "conn_id":"abc", "connected_at":"..."}
TTL: 3600 segundos (renovado a cada heartbeat)
```

**Eventos que Reage:**
- **WebSocket Connect**: Cria entrada com TTL
- **Heartbeat (ping)**: Renova TTL para 3600s
- **WebSocket Disconnect**: Remove entrada
- **TTL Expiration**: Marca usuário offline automaticamente

**Conexões:**
- **← WebSocket Servers**: Registros de sessão
- **→ Message Router (Kafka Consumer)**: Informação de roteamento

**Operações Principais:**
- `register_session()` - Criar sessão ao conectar
- `get_session()` - Buscar servidor WS do usuário
- `renew_session()` - Renovar TTL (heartbeat)
- `remove_session()` - Remover ao desconectar
- `is_online()` - Verificar se usuário está online

**Sharding:**
- Redis Cluster: 10-20 shards
- Particionamento por `user_id` (hash slot)
- Replicação 3x para alta disponibilidade

---

### 3. Message Queue (Kafka)

**Responsabilidades:**
- Desacoplar produção e consumo de mensagens
- Garantir entrega confiável (at-least-once)
- Permitir múltiplos consumidores (fan-out)
- Manter ordem por partição

**Tópicos:**
- `messages.sent` - Mensagens enviadas
- `messages.delivered` - Confirmações de entrega
- `messages.read` - Confirmações de leitura
- `user.presence` - Mudanças online/offline
- `user.typing` - Eventos de digitação
- `media.uploaded` - Upload de mídia concluído

**Consumers (Quem Consome):**

**Consumer 1: Message Persistence**
- Consome `messages.sent`
- Persiste mensagem no Cassandra
- Garante durabilidade

**Consumer 2: Message Router**
- Consome `messages.sent`
- Busca sessão do destinatário no Redis
- Se online: roteia para WS Server correto
- Se offline: envia para Push Service

**Consumer 3: Analytics**
- Consome todos os eventos
- Registra métricas (mensagens/segundo, latência)
- Armazena para análise

**Particionamento:**
- Chave: `conversation_id` (garante ordem)
- 1-on-1: IDs ordenados (`user_123:user_456`)
- Group: `group_id`

**Conexões:**
- **← WebSocket Servers**: Eventos de mensagens
- **→ Cassandra**: Persistência
- **→ WebSocket Servers**: Roteamento
- **→ Push Service**: Notificações offline
- **→ Presence Service**: Atualizações de presença

---

### 4. Message Store (Cassandra)

**Responsabilidades:**
- Armazenar mensagens permanentemente
- Fornecer histórico rápido
- Escalar para petabytes

**Eventos que Reage:**
- **Kafka: messages.sent** → Persiste mensagem
- **Kafka: messages.read** → Atualiza status
- **API: GET /messages** → Retorna histórico

**Tabelas Principais:**
- `messages_by_conversation` - Mensagens por conversa (partition key: conversation_id)
- `user_conversations` - Lista de conversas do usuário (partition key: user_id)
- `message_status` - Status de entrega/leitura

**Queries Principais:**
- Buscar últimas 50 mensagens de uma conversa
- Buscar mensagens antes de um timestamp (paginação)
- Listar conversas do usuário (ordenadas por recente)

**Conexões:**
- **← Kafka Consumer**: Mensagens para persistir
- **← API Servers**: Queries de histórico
- **→ Cache (Redis)**: Popula cache em miss

**Sharding:**
- Partition key: `conversation_id`
- Replicação: RF=3 (3 réplicas)
- Consistency: QUORUM (2 de 3)

---

### 5. Cache Layer (Redis)

**Responsabilidades:**
- Cachear últimas 100 mensagens por conversa
- Reduzir carga no Cassandra
- Acesso ultra-rápido (< 1ms)

**Estrutura:**
```
Key: conversation:{conversation_id}:messages
Type: LIST (LPUSH para adicionar, LRANGE para buscar)
TTL: 24 horas
```

**Eventos que Reage:**
- **Nova mensagem**: Adiciona ao cache (LPUSH)
- **Cache miss**: Busca Cassandra e popula

**Estratégia:**
- Write-through: Escreve no cache ao receber mensagem
- Cache miss: Busca Cassandra, popula cache
- Eviction: LTRIM mantém apenas últimas 100

**Conexões:**
- **← WebSocket Servers**: Adiciona mensagens
- **← API Servers**: Busca histórico
- **→ Cassandra**: Fallback em miss

---

### 6. Presence Service

**Responsabilidades:**
- Rastrear status online/offline
- Notificar contatos sobre mudanças
- Gerenciar "última vez visto"

**Eventos que Reage:**
- **Kafka: user.presence** → Atualiza status
- **WebSocket: ping** → Renova heartbeat

**Estrutura de Dados:**
```
presence:user:{user_id} = "online" (TTL 60s)
presence:user:{user_id}:last_seen = "2026-02-11T13:40:00Z"
```

**Processamento:**

**set_online()**
1. Criar chave no Redis com TTL 60s
2. Buscar lista de contatos
3. Notificar cada contato via WebSocket

**set_offline()**
1. Remover chave do Redis
2. Salvar timestamp "última vez visto"
3. Notificar contatos

**heartbeat()**
1. Renovar TTL para 60s
2. Se TTL expirar → automaticamente offline

**Conexões:**
- **← Kafka**: Eventos de presença
- **← WebSocket Servers**: Heartbeats
- **→ WebSocket Servers**: Notificações

---

### 7. Push Notification Service

**Responsabilidades:**
- Enviar notificações para usuários offline
- Integrar com FCM (Android) e APNs (iOS)
- Gerenciar device tokens

**Eventos que Reage:**
- **Kafka: messages.sent** (quando destinatário offline)

**Processamento:**
1. Buscar device tokens do usuário (pode ter múltiplos dispositivos)
2. Para cada device:
   - Android → Enviar via FCM
   - iOS → Enviar via APNs
3. Incluir dados: sender_name, preview, message_id

**Payload:**
```json
{
  "title": "João",
  "body": "Olá!",
  "data": {
    "message_id": "msg_123",
    "conversation_id": "conv_456"
  }
}
```

**Conexões:**
- **← Kafka Consumer**: Mensagens para offline
- **→ FCM/APNs**: Envio de notificações

---

## 4.2. Fluxo de Mensagem: User A → User B (Passo a Passo)

Vamos entender **exatamente** o que acontece quando User A envia "Oi" para User B.

### 📱 Cenário Inicial

- **User A** está no celular, conectado ao **WS Server 1**
- **User B** está no computador, conectado ao **WS Server 2**
- Ambos estão online

---

### 🔄 Etapa 1: User A Envia a Mensagem

```mermaid
graph LR
    A[👤 User A<br/>Celular] -->|"1. Digita 'Oi'<br/>e clica Enviar"| WSA[🖥️ WS Server 1]
    
    style A fill:#e1f5ff
    style WSA fill:#fff4e1
```

**O que acontece:**
1. User A digita "Oi" no app
2. App envia via WebSocket: `{type: 'message.send', recipient_id: 'user_b', content: 'Oi'}`
3. Mensagem chega no **WS Server 1** (onde User A está conectado)

---

### ⚙️ Etapa 2: WS Server Processa

```mermaid
graph TB
    WSA[🖥️ WS Server 1] -->|2a. Valida| V{✅ Válido?}
    V -->|Sim| G[2b. Gera message_id<br/>msg_789]
    G --> K[2c. Publica no Kafka<br/>Topic: messages.sent]
    K --> ACK[2d. Envia ACK para User A<br/>'Mensagem enviada']
    
    style WSA fill:#fff4e1
    style K fill:#d4f1d4
    style ACK fill:#e1f5ff
```

**O que acontece:**
1. **Validação**: Verifica se User A tem permissão, se conteúdo é válido
2. **Gera ID único**: Cria `message_id = msg_789` (usando Snowflake algorithm)
3. **Publica no Kafka**: Envia evento para o tópico `messages.sent`
4. **ACK imediato**: User A vê ✓ (1 check) - "Mensagem enviada"

**Por que Kafka?** Para desacoplar! O WS Server não precisa esperar salvar no banco ou encontrar User B. Ele só publica e pronto.

---

### 💾 Etapa 3: Persistência (Acontece em Paralelo)

```mermaid
graph LR
    K[📨 Kafka<br/>messages.sent] -->|Consumer 1| DB[(🗄️ Cassandra<br/>Salva mensagem)]
    K -->|Consumer 2| C[(⚡ Redis Cache<br/>Adiciona ao cache)]
    
    style K fill:#d4f1d4
    style DB fill:#ffe1e1
    style C fill:#ffe1cc
```

**O que acontece:**
1. **Consumer de Persistência** lê do Kafka e salva no Cassandra
2. **Consumer de Cache** adiciona mensagem no Redis (últimas 100 mensagens)
3. Isso acontece **em paralelo** com o roteamento (próxima etapa)

**Resultado:** Mensagem está salva permanentemente, mesmo se algo der errado depois.

---

### 🎯 Etapa 4: Roteamento - Encontrar User B

```mermaid
graph TB
    K[📨 Kafka] -->|Consumer 3<br/>Message Router| R{🔍 Buscar User B<br/>no Redis}
    R -->|Consulta| Redis[(⚡ Redis<br/>Session Store)]
    Redis -->|Retorna| INFO[user_b:session<br/>ws_server: WS Server 2<br/>status: online]
    
    style K fill:#d4f1d4
    style Redis fill:#ffe1cc
    style INFO fill:#e1f5ff
```

**O que acontece:**
1. **Message Router Consumer** lê do Kafka
2. Pergunta ao Redis: "Onde está User B?"
3. Redis responde: "User B está conectado no **WS Server 2**"

**Chave no Redis:**
```
Key: user:user_b:session
Value: {
  "ws_server": "ws-server-2",
  "connected_at": "2026-02-11T19:00:00Z"
}
```

---

### 📤 Etapa 5: Entrega para User B (Online)

```mermaid
graph LR
    Router[🎯 Message Router] -->|Roteia para| WSB[🖥️ WS Server 2]
    WSB -->|Envia via WebSocket| B[👤 User B<br/>Computador]
    B -->|ACK| WSB
    
    style Router fill:#d4f1d4
    style WSB fill:#fff4e1
    style B fill:#e1f5ff
```

**O que acontece:**
1. Router envia mensagem para **WS Server 2**
2. WS Server 2 entrega via WebSocket para User B
3. User B recebe e vê "Oi" na tela
4. User B envia ACK de volta

---

### ✅ Etapa 6: Confirmação de Entrega

```mermaid
graph LR
    WSB[🖥️ WS Server 2] -->|Publica| K[📨 Kafka<br/>messages.delivered]
    K -->|Notifica| WSA[🖥️ WS Server 1]
    WSA -->|Atualiza| A[👤 User A<br/>vê ✓✓]
    
    style WSB fill:#fff4e1
    style K fill:#d4f1d4
    style A fill:#e1f5ff
```

**O que acontece:**
1. WS Server 2 publica evento `messages.delivered` no Kafka
2. Kafka notifica WS Server 1
3. User A vê ✓✓ (2 checks) - "Mensagem entregue"

---

### 👀 Etapa 7: User B Lê a Mensagem

```mermaid
graph LR
    B[👤 User B<br/>Abre conversa] -->|message.read| WSB[🖥️ WS Server 2]
    WSB -->|Publica| K[📨 Kafka<br/>messages.read]
    K -->|Atualiza| DB[(🗄️ Cassandra)]
    K -->|Notifica| WSA[🖥️ WS Server 1]
    WSA -->|Atualiza| A[👤 User A<br/>vê ✓✓ azul]
    
    style B fill:#e1f5ff
    style WSB fill:#fff4e1
    style K fill:#d4f1d4
    style A fill:#e1f5ff
```

**O que acontece:**
1. User B abre a conversa
2. App envia `{type: 'message.read', message_id: 'msg_789'}`
3. WS Server 2 publica no Kafka
4. Cassandra atualiza status da mensagem
5. User A vê ✓✓ azul - "Mensagem lida"

---

### 📊 Visão Completa do Fluxo

```mermaid
sequenceDiagram
    participant A as 👤 User A
    participant WS1 as 🖥️ WS Server 1
    participant K as 📨 Kafka
    participant DB as 🗄️ Cassandra
    participant Redis as ⚡ Redis
    participant WS2 as 🖥️ WS Server 2
    participant B as 👤 User B
    
    rect rgb(230, 245, 255)
    Note over A,WS1: ETAPA 1-2: ENVIO
    A->>WS1: "Oi"
    WS1->>WS1: Gera msg_789
    WS1->>K: Publish messages.sent
    WS1-->>A: ✓ Enviada
    end
    
    rect rgb(255, 245, 230)
    Note over K,DB: ETAPA 3: PERSISTÊNCIA
    K->>DB: Salvar mensagem
    end
    
    rect rgb(230, 255, 230)
    Note over K,WS2: ETAPA 4-5: ROTEAMENTO
    K->>Redis: Onde está User B?
    Redis-->>K: WS Server 2
    K->>WS2: Rotear mensagem
    WS2->>B: "Oi"
    end
    
    rect rgb(255, 230, 230)
    Note over B,A: ETAPA 6: CONFIRMAÇÃO
    B-->>WS2: ACK
    WS2->>K: messages.delivered
    K->>WS1: Notificar
    WS1->>A: ✓✓ Entregue
    end
    
    rect rgb(245, 230, 255)
    Note over B,A: ETAPA 7: LEITURA
    B->>WS2: message.read
    WS2->>K: messages.read
    K->>DB: Atualizar status
    K->>WS1: Notificar
    WS1->>A: ✓✓ Lida (azul)
    end
```

---

### 🤔 E se User B estiver OFFLINE?

```mermaid
graph TB
    K[📨 Kafka<br/>Message Router] -->|Busca| Redis[(⚡ Redis)]
    Redis -->|Retorna| NULL[❌ null<br/>User B offline]
    NULL --> Push[📱 Push Service]
    Push -->|FCM/APNs| Phone[📱 Celular de User B<br/>Notificação]
    
    style Redis fill:#ffe1cc
    style NULL fill:#ffe1e1
    style Push fill:#d4f1d4
    style Phone fill:#e1f5ff
```

**O que acontece:**
1. Redis retorna `null` (User B não tem sessão ativa)
2. Message Router envia para **Push Service**
3. Push Service envia notificação via FCM (Android) ou APNs (iOS)
4. User B recebe notificação no celular
5. Quando User B abrir o app, sincroniza mensagens do Cassandra

---

### 🎯 Resumo: Por Onde Passa a Mensagem?

| Etapa | Componente | O que faz |
|-------|-----------|-----------|
| 1️⃣ | **User A → WS Server 1** | Envia mensagem via WebSocket |
| 2️⃣ | **WS Server 1 → Kafka** | Publica evento `messages.sent` |
| 3️⃣ | **Kafka → Cassandra** | Consumer salva permanentemente |
| 3️⃣ | **Kafka → Redis Cache** | Consumer adiciona ao cache |
| 4️⃣ | **Kafka → Redis Session** | Consumer busca onde está User B |
| 5️⃣ | **Redis → WS Server 2** | Informa que User B está no WS Server 2 |
| 6️⃣ | **WS Server 2 → User B** | Entrega via WebSocket |
| 7️⃣ | **User B → WS Server 2 → Kafka → WS Server 1 → User A** | Confirmações (entregue, lida) |

---

### 💡 Por Que Essa Arquitetura?

**1. Por que Kafka no meio?**
- ✅ **Desacoplamento**: WS Server não precisa saber onde está User B
- ✅ **Escalabilidade**: Múltiplos consumers processam em paralelo
- ✅ **Confiabilidade**: Se algo falhar, mensagem não se perde

**2. Por que Redis Session Store?**
- ✅ **Rápido**: Encontrar usuário em < 1ms
- ✅ **Distribuído**: Qualquer servidor pode consultar
- ✅ **TTL automático**: Sessões expiram automaticamente

**3. Por que Cassandra?**
- ✅ **Escala**: Bilhões de mensagens
- ✅ **Escrita rápida**: Otimizado para append
- ✅ **Particionamento**: Cada conversa em uma partição

---

---

## 5. Design Detalhado: Envio de Mensagem

### Fluxo Completo (1-on-1 Chat)

```mermaid
sequenceDiagram
    participant A as User A<br/>(Sender)
    participant WSA as WS Server A
    participant Redis as Session Store
    participant Kafka as Message Queue
    participant DB as Cassandra
    participant WSB as WS Server B
    participant B as User B<br/>(Receiver)
    participant Push as Push Service
    
    A->>WSA: Send message via WebSocket
    
    WSA->>WSA: Validate & generate message_id
    
    WSA->>Kafka: Publish message event
    Note over Kafka: Topic: messages.sent
    
    WSA-->>A: ACK (message sent)
    
    par Parallel Processing
        Kafka->>DB: Persist message
        DB-->>Kafka: Stored
        
        Kafka->>Redis: Check if User B online
        
        alt User B is online
            Redis-->>Kafka: WS Server B
            Kafka->>WSB: Forward message
            WSB->>B: Deliver via WebSocket
            B-->>WSB: ACK (delivered)
            WSB->>Kafka: Update status: delivered
            Kafka->>WSA: Notify sender
            WSA->>A: Show "delivered" (2 checks)
        else User B is offline
            Redis-->>Kafka: User B offline
            Kafka->>Push: Send push notification
            Push->>B: Push to device
        end
    end
    
    B->>WSB: Mark as read
    WSB->>Kafka: Update status: read
    Kafka->>DB: Update message status
    Kafka->>WSA: Notify sender
    WSA->>A: Show "read" (2 blue checks)
```

### Passos Detalhados

1. **User A envia mensagem**
   - Cliente envia via WebSocket para WS Server A
   - Payload: `{recipient_id, content, type}`

2. **WS Server processa**
   - Valida autenticação e autorização
   - Gera `message_id` único (Snowflake)
   - Adiciona timestamp

3. **Publica no Kafka**
   - Tópico: `messages.sent`
   - Permite processamento assíncrono e escalável

4. **Persistência**
   - Consumer do Kafka salva no Cassandra
   - Garante durabilidade

5. **Roteamento**
   - Consulta Session Store (Redis) para encontrar WS Server do User B
   - Se online: envia via WebSocket
   - Se offline: envia push notification

6. **Confirmações**
   - Sent: Mensagem aceita pelo servidor
   - Delivered: Mensagem chegou ao dispositivo do destinatário
   - Read: Destinatário leu a mensagem

---

## 6. Design Detalhado: Group Chat

### Desafio

Em um grupo com **N membros**, como entregar a mensagem para todos eficientemente?

### Abordagem 1: Fan-out on Write

**Como funciona:**
1. Quando User A envia mensagem para grupo de 100 pessoas
2. Servidor cria **100 cópias** da mensagem
3. Envia individualmente para cada membro

**Vantagens:**
- ✅ Leitura rápida (mensagem já está na inbox do usuário)
- ✅ Simples de implementar

**Desvantagens:**
- ❌ Escrita lenta para grupos grandes
- ❌ Alto uso de armazenamento (duplicação)
- ❌ Não escala para grupos muito grandes (> 1000 membros)

### Abordagem 2: Fan-out on Read

**Como funciona:**
1. Armazenar mensagem **uma vez** na tabela do grupo
2. Quando usuário abre o grupo, buscar mensagens da tabela do grupo

**Vantagens:**
- ✅ Escrita rápida
- ✅ Armazenamento eficiente
- ✅ Escala para grupos grandes

**Desvantagens:**
- ❌ Leitura mais lenta (precisa buscar de múltiplas fontes)
- ❌ Complexo para implementar "unread count"

### ✅ Solução Híbrida

**Estratégia:**
- **Grupos pequenos** (< 100 membros): Fan-out on write
- **Grupos grandes** (> 100 membros): Fan-out on read

**Implementação:**
```python
def send_group_message(group_id, message):
    group = get_group(group_id)
    
    if len(group.members) <= 100:
        # Fan-out on write
        for member in group.members:
            create_inbox_message(member.id, message)
    else:
        # Fan-out on read
        store_group_message(group_id, message)
```

---

## 7. Schema de Banco de Dados (Cassandra)

### Por que Cassandra?

- ✅ Escrita rápida (otimizado para append)
- ✅ Escalabilidade horizontal
- ✅ Alta disponibilidade
- ✅ Particionamento natural por usuário/conversa

### Tabela: `messages_by_conversation`

```cql
CREATE TABLE messages_by_conversation (
    conversation_id UUID,
    message_id TIMEUUID,
    sender_id UUID,
    content TEXT,
    type TEXT,  -- 'text', 'image', 'video', 'file'
    media_url TEXT,
    created_at TIMESTAMP,
    status TEXT,  -- 'sent', 'delivered', 'read'
    PRIMARY KEY (conversation_id, message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

**Partition Key:** `conversation_id` (todas as mensagens de uma conversa na mesma partição)  
**Clustering Key:** `message_id` (ordenado por tempo, mais recentes primeiro)

**Query:**
```cql
-- Buscar últimas 50 mensagens
SELECT * FROM messages_by_conversation
WHERE conversation_id = ?
LIMIT 50;

-- Buscar mensagens antes de um timestamp (pagination)
SELECT * FROM messages_by_conversation
WHERE conversation_id = ?
AND message_id < ?
LIMIT 50;
```

### Tabela: `user_conversations`

```cql
CREATE TABLE user_conversations (
    user_id UUID,
    conversation_id UUID,
    last_message_id TIMEUUID,
    last_message_preview TEXT,
    unread_count INT,
    updated_at TIMESTAMP,
    PRIMARY KEY (user_id, updated_at, conversation_id)
) WITH CLUSTERING ORDER BY (updated_at DESC);
```

**Query:**
```cql
-- Listar conversas do usuário (ordenadas por mais recente)
SELECT * FROM user_conversations
WHERE user_id = ?
LIMIT 20;
```

### Tabela: `group_members`

```cql
CREATE TABLE group_members (
    group_id UUID,
    user_id UUID,
    role TEXT,  -- 'admin', 'member'
    joined_at TIMESTAMP,
    PRIMARY KEY (group_id, user_id)
);
```

---

## 8. WebSocket vs Long Polling vs Server-Sent Events

### Comparação

| Aspecto | WebSocket | Long Polling | SSE |
|---------|-----------|--------------|-----|
| **Bidirecional** | ✅ Sim | ✅ Sim | ❌ Apenas servidor → cliente |
| **Overhead** | ✅ Baixo | ❌ Alto (HTTP headers) | ⚠️ Médio |
| **Latência** | ✅ Muito baixa | ❌ Alta | ✅ Baixa |
| **Suporte de Proxy** | ⚠️ Pode ter problemas | ✅ Funciona sempre | ✅ Bom |
| **Complexidade** | ⚠️ Média | ✅ Simples | ✅ Simples |
| **Escalabilidade** | ✅ Alta | ❌ Baixa | ✅ Alta |

### ✅ Decisão: WebSocket

**Justificativa:**
- Baixa latência (crítico para chat)
- Bidirecional (cliente e servidor enviam mensagens)
- Eficiente (conexão persistente, sem overhead de HTTP)

**Fallback:** Long Polling para ambientes que bloqueiam WebSocket

---

## 9. Session Management (Redis)

### Problema

Como saber em **qual servidor WebSocket** um usuário está conectado?

### Solução: Session Store com Redis

**Estrutura:**
```redis
# Key: user:{user_id}:session
# Value: {ws_server_id, connection_id, connected_at}

SET user:123:session '{"ws_server": "ws-server-5", "conn_id": "abc", "connected_at": "2026-02-11T13:40:00Z"}'
EXPIRE user:123:session 3600
```

**Fluxo:**

1. **Conexão:**
   - Criar entrada no Redis com TTL de 1 hora
   - Armazenar: ws_server_id, connection_id, timestamp

2. **Roteamento de Mensagem:**
   - Buscar sessão do destinatário no Redis
   - Se online: enviar para o WS Server correto
   - Se offline: enviar push notification

3. **Desconexão:**
   - Remover entrada do Redis

### Heartbeat

Para manter a sessão ativa:
- Cliente envia ping a cada 30 segundos
- Servidor renova TTL para 3600 segundos

---

## 10. Presence Service (Online/Offline)

### Desafio

Como rastrear se um usuário está online/offline em tempo real?

### Solução 1: Heartbeat-Based

**Como funciona:**
1. Cliente envia heartbeat a cada 30 segundos
2. Servidor atualiza timestamp no Redis
3. Background job marca usuários como offline se não receberam heartbeat em 1 minuto

**Implementação:**
- Cliente envia heartbeat a cada 30 segundos
- Servidor cria chave no Redis com TTL 60s
- Background job: Redis expira automaticamente keys antigas
- Se key não existe → usuário offline

**Broadcast de Status:**
- Buscar lista de contatos do usuário
- Enviar notificação de presença para cada contato via WebSocket

### Solução 2: Event-Based

**Como funciona:**
1. Quando usuário conecta WebSocket → evento "user.online"
2. Quando desconecta → evento "user.offline"
3. Kafka distribui eventos para interessados

**Vantagens:**
- ✅ Tempo real
- ✅ Escalável

**Desvantagens:**
- ❌ Pode ter falsos positivos (conexão cai temporariamente)

### ✅ Solução Híbrida

Combinar ambas:
- Eventos para mudanças imediatas
- Heartbeat para validação periódica

---

## 11. Typing Indicator ("Digitando...")

### Implementação

**Cliente:**
- Detectar input no campo de texto
- Enviar `typing.start` apenas uma vez a cada 3 segundos
- Após 3 segundos sem digitar, enviar `typing.stop`
- Usar debounce para evitar spam

**Servidor:**
- Receber evento `typing.start`
- Buscar participantes da conversa
- Fazer broadcast para todos exceto o sender
- Não persistir (apenas em memória)

**Otimização:** Não persistir typing events (apenas broadcast em memória)

---

## 12. Read Receipts (Confirmação de Leitura)

### Implementação

**Fluxo:**

```mermaid
sequenceDiagram
    participant A as User A
    participant WSA as WS Server A
    participant Kafka
    participant DB as Cassandra
    participant WSB as WS Server B
    participant B as User B
    
    B->>WSB: Mark messages as read
    WSB->>Kafka: Publish read event
    
    par Parallel
        Kafka->>DB: Update message status
        Kafka->>WSA: Notify sender
    end
    
    WSA->>A: Show blue checks
```

**Schema:**
```cql
CREATE TABLE message_read_receipts (
    message_id TIMEUUID,
    user_id UUID,
    read_at TIMESTAMP,
    PRIMARY KEY (message_id, user_id)
);
```

**Otimização para Grupos:**
- Não mostrar quem leu individualmente (muito custoso)
- Apenas mostrar "Lido por 15 pessoas"

---

## 13. Sincronização Multi-Dispositivo

### Desafio

Usuário tem WhatsApp no celular, tablet e web. Como sincronizar mensagens?

### Solução: Message Sync Service

**Quando usuário conecta novo dispositivo:**

1. **Buscar mensagens desde último sync:**
   - Buscar todas as conversas do usuário
   - Para cada conversa, buscar mensagens desde `last_sync_timestamp`
   - Retornar lista agregada de mensagens

2. **Manter todos os dispositivos atualizados:**
   - Buscar todas as sessões ativas do usuário (Redis SET)
   - Enviar mensagem para cada sessão/dispositivo
   - Garantir sincronização em tempo real

**Redis Structure:**
```redis
# Múltiplas sessões por usuário
SADD user:123:sessions '{"ws_server": "ws-1", "device": "mobile"}'
SADD user:123:sessions '{"ws_server": "ws-3", "device": "web"}'
```

---

## 14. Media Sharing (Fotos, Vídeos)

### Fluxo de Upload

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant S3
    participant Kafka
    participant Thumbnail as Thumbnail Service
    participant CDN
    
    Client->>API: Request upload URL
    API->>S3: Generate presigned URL
    S3-->>API: Presigned URL
    API-->>Client: Upload URL
    
    Client->>S3: Upload file directly
    S3-->>Client: Upload complete
    
    Client->>API: Send message with media_url
    API->>Kafka: Publish message
    
    Kafka->>Thumbnail: Generate thumbnail
    Thumbnail->>S3: Save thumbnail
    
    S3->>CDN: Replicate to edge
```

### Otimizações

1. **Compressão:**
   - Imagens: Redimensionar e comprimir (JPEG quality 85%)
   - Vídeos: Transcodificar para H.264

2. **Thumbnails:**
   - Gerar thumbnails pequenos (200x200) para preview
   - Lazy load imagens completas

3. **CDN:**
   - Servir mídia via CloudFront/Cloudflare
   - Cache em edge locations

4. **Progressive Upload:**
   - Enviar mensagem imediatamente com placeholder
   - Atualizar com mídia quando upload completo

**Schema:**
```cql
CREATE TABLE media_files (
    file_id UUID PRIMARY KEY,
    user_id UUID,
    file_type TEXT,  -- 'image', 'video', 'document'
    original_url TEXT,
    thumbnail_url TEXT,
    file_size BIGINT,
    uploaded_at TIMESTAMP
);
```

---

## 15. Push Notifications

### Quando Enviar?

- Usuário está offline
- Usuário está online mas app está em background
- Mensagem em grupo (com rate limiting)

### Implementação

**Fluxo:**
1. Verificar se destinatário está online (Redis)
2. Se offline: enviar push notification
3. Incluir: nome do sender, preview da mensagem, badge count

**Integração com FCM/APNs:**
1. Buscar device tokens do usuário (pode ter múltiplos)
2. Criar payload com título, corpo e dados extras
3. Enviar via Firebase Cloud Messaging (Android) ou APNs (iOS)
4. Incluir conversation_id e message_id nos dados

### Otimizações

1. **Batching:** Agrupar notificações de mesma conversa
2. **Rate Limiting:** Máximo 1 notificação por conversa a cada 5 segundos
3. **Smart Notifications:** Não notificar se usuário está ativo em outro dispositivo

---

## 16. Segurança e Criptografia

### End-to-End Encryption (E2EE)

**Protocolo:** Signal Protocol (usado por WhatsApp, Signal)

**Como funciona:**

1. **Key Exchange (Diffie-Hellman):**
   ```
   User A gera par de chaves: (public_A, private_A)
   User B gera par de chaves: (public_B, private_B)
   
   Trocam chaves públicas via servidor
   
   Ambos derivam shared_secret usando:
   shared_secret = ECDH(private_A, public_B)
   ```

2. **Encriptação:**
   - Cliente A encripta mensagem com shared_secret
   - Envia ciphertext para servidor
   - Servidor apenas roteia (não pode ler)

3. **Decriptação:**
   - Cliente B recebe ciphertext do servidor
   - Decripta usando shared_secret
   - Obtém plaintext original

**Importante:** Servidor **nunca** tem acesso ao `shared_secret`

### Autenticação

**JWT (JSON Web Tokens):**
- Header: `Authorization: Bearer <token>`
- Validado em cada requisição

**Refresh Tokens:**
- Access token: 15 minutos (curta duração)
- Refresh token: 30 dias (renovação)

### Rate Limiting

Prevenir spam e abuso:
- Máximo 100 mensagens por minuto por usuário
- Implementar com Token Bucket ou Sliding Window
- Retornar 429 (Too Many Requests) se exceder

---

## 17. Escalabilidade

### Sharding de WebSocket Servers

**Problema:** 250 milhões de conexões simultâneas

**Solução:**
- Cada servidor WebSocket suporta ~50,000 conexões
- Necessário: 250M ÷ 50K = **5,000 servidores WebSocket**

**Load Balancing:**
- Usar **Consistent Hashing** para distribuir usuários
- Usuário sempre conecta ao mesmo servidor (quando possível)

### Sharding de Cassandra

**Partition Key:** `conversation_id`

**Distribuição:**
```
Cluster 1: conversation_ids hash % 10 == 0
Cluster 2: conversation_ids hash % 10 == 1
...
Cluster 10: conversation_ids hash % 10 == 9
```

**Replicação:**
- Replication Factor = 3
- Quorum reads/writes para consistência

### Kafka Partitioning

**Tópico:** `messages.sent`  
**Partições:** 100 partições

**Partition Key:** `conversation_id`

**Benefícios:**
- Mensagens da mesma conversa sempre na mesma partição (ordem preservada)
- Paralelismo no processamento

---

## 18. Monitoramento e Métricas

### Métricas Chave

1. **Latência de Mensagem**
   - Tempo desde envio até entrega
   - Target: P99 < 200ms

2. **WebSocket Connection Count**
   - Conexões ativas por servidor
   - Target: < 50,000 por servidor

3. **Message Throughput**
   - Mensagens/segundo
   - Monitorar picos

4. **Delivery Success Rate**
   - % de mensagens entregues com sucesso
   - Target: > 99.9%

5. **Push Notification Delivery**
   - Taxa de entrega de notificações
   - Target: > 95%

### Alertas

- Latência P99 > 500ms
- WebSocket connections > 45,000 (90% capacidade)
- Kafka lag > 10,000 mensagens
- Cassandra disk > 80%

### Logging

Registrar eventos importantes com contexto:
- message_id, sender_id, recipient_id
- latency_ms (tempo de processamento)
- ws_server_id (para debugging)
- timestamp, status, error_code (se houver)

---

## 19. Trade-offs e Decisões

### 1. Consistência vs Disponibilidade

**CAP Theorem:** Não é possível ter Consistency, Availability e Partition Tolerance simultaneamente.

**Decisão:** Priorizar **Availability** e **Partition Tolerance**

**Justificativa:**
- Chat deve estar sempre disponível
- Eventual consistency é aceitável (mensagens podem chegar fora de ordem temporariamente)

### 2. WebSocket Servers: Stateful vs Stateless

**Stateful:**
- ✅ Conexões persistentes
- ❌ Difícil de escalar (sticky sessions)

**Stateless:**
- ✅ Fácil de escalar
- ❌ Precisa de Session Store (Redis)

**Decisão:** Stateful com Session Store (híbrido)

### 3. Message Storage: SQL vs NoSQL

| Aspecto | PostgreSQL | Cassandra |
|---------|------------|-----------|
| **Escrita** | ⚠️ Boa | ✅ Excelente |
| **Leitura** | ✅ Flexível | ⚠️ Limitada |
| **Escalabilidade** | ❌ Vertical | ✅ Horizontal |
| **Consistência** | ✅ ACID | ⚠️ Eventual |

**Decisão:** Cassandra para escala e performance de escrita

---

## 20. Perguntas Comuns em Entrevistas

### 1. "Como você garante a ordem das mensagens?"

**Resposta:**
- Usar **TIMEUUID** como message_id (contém timestamp)
- Cassandra clustering key ordena por message_id
- Kafka partitioning por conversation_id preserva ordem

### 2. "Como você lida com mensagens não entregues?"

**Resposta:**
- Mensagens são persistidas no Cassandra imediatamente
- Quando usuário volta online, sincroniza mensagens desde last_seen
- Push notifications para usuários offline

### 3. "Como você escala para bilhões de mensagens?"

**Resposta:**
- Sharding de Cassandra por conversation_id
- Kafka para processamento assíncrono
- Cache (Redis) para mensagens recentes
- Arquivamento de mensagens antigas (cold storage)

### 4. "Como você implementa group chat para 100,000 membros?"

**Resposta:**
- Fan-out on read (não duplicar mensagens)
- Armazenar mensagens na tabela do grupo
- Não enviar push notification para todos (apenas menções)
- Usar canais (broadcast) em vez de grupos tradicionais

### 5. "Como você garante que mensagens não sejam perdidas?"

**Resposta:**
- Persistência no Cassandra (replication factor 3)
- Kafka com replicação
- ACKs em cada etapa (sent, delivered, read)
- Retry logic com exponential backoff

---

## 21. Extensões e Melhorias

1. **Voice/Video Calls**: WebRTC para chamadas P2P
2. **Stories/Status**: Conteúdo temporário (24h)
3. **Reactions**: Emojis em mensagens
4. **Threads**: Respostas organizadas em threads
5. **Message Search**: Elasticsearch para busca full-text
6. **Bots**: API para integração de bots
7. **Channels**: Broadcast para milhões de usuários
8. **Message Forwarding**: Encaminhar mensagens
9. **Voice Messages**: Gravação e reprodução de áudio
10. **Location Sharing**: Compartilhar localização em tempo real

---

## 22. Recursos Adicionais

### Implementações Open-Source

- [Rocket.Chat](https://github.com/RocketChat/Rocket.Chat)
- [Mattermost](https://github.com/mattermost/mattermost-server)
- [Matrix](https://github.com/matrix-org/synapse)

### Artigos Técnicos

- [WhatsApp Engineering Blog](https://engineering.fb.com/category/whatsapp/)
- [Discord Engineering: How Discord Stores Billions of Messages](https://discord.com/blog/how-discord-stores-billions-of-messages)
- [Slack Engineering: Scaling Slack](https://slack.engineering/)

### Protocolos

- [Signal Protocol (E2EE)](https://signal.org/docs/)
- [XMPP (Jabber)](https://xmpp.org/)
- [Matrix Protocol](https://matrix.org/)

---

## Conclusão

O design de um **Chat System** é um dos mais complexos e completos em system design, cobrindo:

✅ **Real-time communication** com WebSocket  
✅ **Distributed systems** com Kafka e Cassandra  
✅ **Caching strategies** para performance  
✅ **Scalability** para bilhões de mensagens  
✅ **Security** com end-to-end encryption  
✅ **Multi-device sync** e offline support  

Este design é frequentemente pedido em entrevistas de empresas como:
- **Meta** (WhatsApp, Messenger)
- **Google** (Google Chat)
- **Microsoft** (Teams)
- **Slack**
- **Discord**

**Próximo passo:** Desenhe este sistema considerando diferentes trade-offs! 🚀
