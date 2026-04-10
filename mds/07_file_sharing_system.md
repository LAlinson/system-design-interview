# System Design: File Sharing System (Dropbox/Google Drive)

## 1. Introdução

Um **File Sharing System** permite usuários armazenar, sincronizar e compartilhar arquivos entre múltiplos dispositivos.

**Exemplos:** Dropbox, Google Drive, OneDrive

---

## 2. Requisitos

### Funcionais
1. Upload/download de arquivos
2. Sincronização automática entre dispositivos
3. Compartilhamento de arquivos/pastas
4. Versionamento de arquivos
5. Offline access
6. Notificações de mudanças

### Não-Funcionais
1. **Confiabilidade**: Arquivos não podem ser perdidos
2. **Disponibilidade**: 99.99% uptime
3. **Escalabilidade**: Petabytes de dados
4. **Performance**: Sync rápido, baixa latência
5. **Consistência**: Eventual consistency aceitável

---

## 3. Estimativas de Capacidade

```
100M usuários
Cada usuário: 200 arquivos, 10 GB
Total: 1 Exabyte de dados

Upload: 100 arquivos/segundo
Download: 1000 arquivos/segundo
Sync: 10,000 operações/segundo
```

---

## 4. Arquitetura

```mermaid
flowchart TB
    subgraph Clients["Clientes"]
        Desktop[Desktop App]
        Mobile[Mobile App]
        Web[Web App]
    end
    
    subgraph Gateway["API Gateway"]
        LB[Load Balancer]
        API[API Servers]
    end
    
    subgraph Services["Services"]
        MetadataService[Metadata Service]
        SyncService[Sync Service]
        NotificationService[Notification Service]
    end
    
    subgraph Storage["Storage"]
        MetadataDB[(PostgreSQL<br/>Metadata)]
        BlockStore[(S3<br/>File Blocks)]
        Cache[(Redis<br/>Cache)]
    end
    
    subgraph Queue["Message Queue"]
        Kafka[Kafka]
    end
    
    Desktop & Mobile & Web --> LB
    LB --> API
    
    API --> MetadataService
    API --> SyncService
    
    MetadataService --> MetadataDB
    MetadataService --> Cache
    
    SyncService --> Kafka
    Kafka --> NotificationService
    
    API --> BlockStore
```

---

## 5. Componentes Principais

### Chunking (Divisão em Blocos)

**Por que?** Eficiência e deduplicação

```python
import hashlib

def chunk_file(file_path, chunk_size=4*1024*1024):  # 4 MB chunks
    """Dividir arquivo em chunks"""
    chunks = []
    
    with open(file_path, 'rb') as f:
        while True:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            
            # Calcular hash do chunk
            chunk_hash = hashlib.sha256(chunk).hexdigest()
            
            chunks.append({
                'hash': chunk_hash,
                'size': len(chunk),
                'data': chunk
            })
    
    return chunks
```

**Vantagens:**
- ✅ Upload apenas chunks modificados
- ✅ Deduplicação (mesmo chunk usado por múltiplos arquivos)
- ✅ Retry granular (apenas chunk que falhou)
- ✅ Paralelização

### Metadata Schema

```sql
CREATE TABLE files (
    file_id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT,
    mime_type VARCHAR(100),
    is_folder BOOLEAN DEFAULT FALSE,
    parent_folder_id UUID,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    deleted_at TIMESTAMP,
    
    INDEX idx_user_path (user_id, file_path),
    INDEX idx_parent (parent_folder_id)
);

CREATE TABLE file_chunks (
    chunk_id UUID PRIMARY KEY,
    file_id UUID NOT NULL,
    chunk_index INT NOT NULL,
    chunk_hash VARCHAR(64) NOT NULL,
    chunk_size BIGINT NOT NULL,
    s3_key VARCHAR(255) NOT NULL,
    
    UNIQUE (file_id, chunk_index),
    INDEX idx_hash (chunk_hash)
);

CREATE TABLE file_versions (
    version_id UUID PRIMARY KEY,
    file_id UUID NOT NULL,
    version_number INT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    created_by BIGINT,
    
    INDEX idx_file (file_id, version_number DESC)
);
```

---

## 6. Sync Algorithm

### Delta Sync (Sincronização Incremental)

```python
class FileSyncClient:
    def __init__(self, user_id):
        self.user_id = user_id
        self.local_state = {}  # {file_path: {hash, modified_at}}
    
    def sync(self):
        # 1. Buscar estado do servidor
        server_state = self.get_server_state()
        
        # 2. Comparar com estado local
        changes = self.compute_diff(self.local_state, server_state)
        
        # 3. Aplicar mudanças
        for change in changes:
            if change['type'] == 'upload':
                self.upload_file(change['file_path'])
            elif change['type'] == 'download':
                self.download_file(change['file_path'])
            elif change['type'] == 'delete':
                self.delete_file(change['file_path'])
        
        # 4. Atualizar estado local
        self.local_state = server_state
    
    def compute_diff(self, local, server):
        changes = []
        
        # Arquivos para upload (novos ou modificados localmente)
        for path, local_meta in local.items():
            if path not in server:
                changes.append({'type': 'upload', 'file_path': path})
            elif local_meta['hash'] != server[path]['hash']:
                if local_meta['modified_at'] > server[path]['modified_at']:
                    changes.append({'type': 'upload', 'file_path': path})
                else:
                    changes.append({'type': 'download', 'file_path': path})
        
        # Arquivos para download (novos no servidor)
        for path in server:
            if path not in local:
                changes.append({'type': 'download', 'file_path': path})
        
        # Arquivos para deletar
        for path in local:
            if path not in server:
                changes.append({'type': 'delete', 'file_path': path})
        
        return changes
```

### Block-Level Sync (Rsync-like)

```python
def sync_file_blocks(local_file, remote_file):
    """Sincronizar apenas blocos modificados"""
    local_chunks = chunk_file(local_file)
    remote_chunks = get_remote_chunks(remote_file)
    
    chunks_to_upload = []
    
    for i, local_chunk in enumerate(local_chunks):
        if i >= len(remote_chunks) or local_chunk['hash'] != remote_chunks[i]['hash']:
            chunks_to_upload.append({
                'index': i,
                'hash': local_chunk['hash'],
                'data': local_chunk['data']
            })
    
    # Upload apenas chunks modificados
    if chunks_to_upload:
        upload_chunks(remote_file, chunks_to_upload)
```

---

## 7. Conflict Resolution

### Last-Write-Wins (LWW)

```python
def resolve_conflict_lww(local_version, remote_version):
    if local_version['modified_at'] > remote_version['modified_at']:
        return 'use_local'
    else:
        return 'use_remote'
```

### Versioning (Manter Ambas)

```python
def resolve_conflict_versioning(file_path, local_version, remote_version):
    # Renomear arquivo local
    base, ext = os.path.splitext(file_path)
    conflicted_path = f"{base} (conflicted copy {datetime.now():%Y-%m-%d}){ext}"
    
    # Manter ambas as versões
    return {
        'local': conflicted_path,
        'remote': file_path
    }
```

---

## 8. Deduplicação

### Content-Addressable Storage

```python
def upload_chunk_deduplicated(chunk_data):
    # Hash do chunk
    chunk_hash = hashlib.sha256(chunk_data).hexdigest()
    
    # Verificar se chunk já existe
    if chunk_exists(chunk_hash):
        # Apenas criar referência, não fazer upload
        return {'hash': chunk_hash, 'uploaded': False}
    
    # Upload do chunk
    s3_key = f"chunks/{chunk_hash[:2]}/{chunk_hash}"
    s3.put_object(Bucket='file-storage', Key=s3_key, Body=chunk_data)
    
    return {'hash': chunk_hash, 'uploaded': True, 's3_key': s3_key}
```

**Economia de Armazenamento:**
```
Sem deduplicação: 1 EB
Com deduplicação (30% economia): 700 PB
```

---

## 9. Versionamento

### Implementação

```python
def create_new_version(file_id, user_id):
    # Buscar versão atual
    current_version = db.query("""
        SELECT MAX(version_number) as current
        FROM file_versions
        WHERE file_id = ?
    """, file_id)
    
    # Criar nova versão
    new_version = (current_version or 0) + 1
    
    db.execute("""
        INSERT INTO file_versions (file_id, version_number, created_by)
        VALUES (?, ?, ?)
    """, file_id, new_version, user_id)
    
    return new_version

def restore_version(file_id, version_number):
    # Buscar chunks da versão específica
    chunks = db.query("""
        SELECT * FROM file_chunks
        WHERE file_id = ? AND version_number = ?
        ORDER BY chunk_index
    """, file_id, version_number)
    
    # Reconstruir arquivo
    file_data = b''.join([download_chunk(c['s3_key']) for c in chunks])
    
    return file_data
```

---

## 10. Notificações em Tempo Real

### Long Polling

```python
@app.route('/api/sync/poll')
def long_poll():
    user_id = get_current_user()
    last_sync = request.args.get('last_sync')
    
    # Esperar até ter mudanças (timeout 30s)
    timeout = 30
    start = time.time()
    
    while time.time() - start < timeout:
        changes = get_changes_since(user_id, last_sync)
        if changes:
            return jsonify(changes)
        time.sleep(1)
    
    return jsonify([])  # Timeout, sem mudanças
```

### WebSocket

```python
@socketio.on('subscribe_sync')
def handle_subscribe(data):
    user_id = get_current_user()
    join_room(f"user_{user_id}")

def notify_file_change(user_id, file_id, change_type):
    emit('file_changed', {
        'file_id': file_id,
        'type': change_type,  # 'created', 'updated', 'deleted'
        'timestamp': datetime.now()
    }, room=f"user_{user_id}")
```

---

## 11. Compartilhamento de Arquivos

### Permissões

```sql
CREATE TABLE file_shares (
    share_id UUID PRIMARY KEY,
    file_id UUID NOT NULL,
    shared_by BIGINT NOT NULL,
    shared_with BIGINT,  -- NULL para link público
    permission VARCHAR(20) NOT NULL,  -- 'view', 'edit'
    share_link VARCHAR(255) UNIQUE,
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);
```

### Gerar Link de Compartilhamento

```python
import secrets

def create_share_link(file_id, user_id, permission='view', expires_in_days=7):
    # Gerar token único
    share_token = secrets.token_urlsafe(32)
    share_link = f"https://drive.example.com/s/{share_token}"
    
    # Salvar no banco
    db.execute("""
        INSERT INTO file_shares 
        (file_id, shared_by, permission, share_link, expires_at)
        VALUES (?, ?, ?, ?, ?)
    """, file_id, user_id, permission, share_link, 
         datetime.now() + timedelta(days=expires_in_days))
    
    return share_link
```

---

## 12. Offline Access

### Local Cache

```python
class OfflineCache:
    def __init__(self, cache_dir):
        self.cache_dir = cache_dir
        self.index = {}  # {file_id: local_path}
    
    def cache_file(self, file_id, file_data):
        local_path = os.path.join(self.cache_dir, file_id)
        
        with open(local_path, 'wb') as f:
            f.write(file_data)
        
        self.index[file_id] = local_path
    
    def get_cached_file(self, file_id):
        if file_id in self.index:
            with open(self.index[file_id], 'rb') as f:
                return f.read()
        return None
    
    def sync_when_online(self):
        if is_online():
            # Upload arquivos modificados offline
            for file_id in self.get_modified_files():
                upload_file(file_id)
```

---

## 13. Otimizações

### 1. Compression

```python
import gzip

def compress_chunk(chunk_data):
    return gzip.compress(chunk_data)

def decompress_chunk(compressed_data):
    return gzip.decompress(compressed_data)
```

### 2. CDN para Downloads

```python
def get_download_url(file_id):
    # Gerar URL assinada do CloudFront
    cloudfront_url = f"https://cdn.example.com/files/{file_id}"
    
    # Assinar URL (válida por 1 hora)
    signed_url = sign_url(cloudfront_url, expires_in=3600)
    
    return signed_url
```

### 3. Lazy Loading

```python
# Carregar apenas metadados inicialmente
def list_files(user_id, folder_id):
    files = db.query("""
        SELECT file_id, file_name, file_size, mime_type, updated_at
        FROM files
        WHERE user_id = ? AND parent_folder_id = ?
        AND deleted_at IS NULL
    """, user_id, folder_id)
    
    return files  # Sem carregar conteúdo
```

---

## 14. Escalabilidade

### Sharding de Metadata

```python
def get_shard(user_id, num_shards=100):
    return hash(user_id) % num_shards

# Cada shard é um banco PostgreSQL separado
db_shard = get_db_connection(shard_id=get_shard(user_id))
```

### Object Storage (S3)

```
Bucket structure:
s3://file-storage/
  chunks/
    00/
      00a1b2c3...  (chunk hash)
    01/
      01d4e5f6...
```

---

## 15. Perguntas de Entrevista

**1. Como você sincroniza arquivos grandes eficientemente?**
- Chunking (4 MB blocks)
- Upload apenas chunks modificados
- Paralelização de uploads

**2. Como você lida com conflitos?**
- Last-write-wins para simplicidade
- Versioning para preservar ambas
- Notificar usuário sobre conflitos

**3. Como você economiza armazenamento?**
- Deduplicação baseada em hash
- Compressão de chunks
- Versionamento incremental (delta)

**4. Como você garante consistência?**
- Eventual consistency aceitável
- Metadata transactions no PostgreSQL
- Sync protocol com checksums

---

## Conclusão

File Sharing System cobre:
- ✅ Chunking e deduplicação
- ✅ Sync algorithms
- ✅ Conflict resolution
- ✅ Versionamento
- ✅ Offline access

**Empresas:** Dropbox, Google, Microsoft, Box
