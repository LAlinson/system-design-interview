# System Design: Web Crawler (Google/Bing)

## 1. Introdução

Um **Web Crawler** (ou spider/bot) é um sistema que navega automaticamente pela web, baixando e indexando páginas para motores de busca.

**Exemplos:** Googlebot, Bingbot, Scrapy

---

## 2. Requisitos

### Funcionais
1. Baixar páginas web dadas URLs seeds
2. Extrair links de páginas HTML
3. Seguir links e crawlear recursivamente
4. Armazenar conteúdo para indexação
5. Respeitar robots.txt
6. Detectar e evitar duplicatas

### Não-Funcionais
1. **Escalabilidade**: Bilhões de páginas
2. **Politeness**: Não sobrecarregar servidores
3. **Robustez**: Lidar com falhas
4. **Extensibilidade**: Suportar novos tipos de conteúdo

---

## 3. Arquitetura

```mermaid
flowchart TB
    Seeds[Seed URLs] --> Frontier
    
    subgraph CrawlerSystem["Crawler System"]
        Frontier[URL Frontier<br/>Priority Queue]
        Fetcher[Fetcher Pool]
        Parser[HTML Parser]
        Dedup[Deduplicator<br/>Bloom Filter]
        Storage[(Content Store<br/>Distributed FS)]
    end
    
    subgraph Politeness["Politeness"]
        RobotsCache[(robots.txt Cache)]
        RateLimiter[Per-Domain<br/>Rate Limiter]
    end
    
    Frontier --> Fetcher
    Fetcher --> RobotsCache
    Fetcher --> RateLimiter
    Fetcher --> Parser
    
    Parser --> Dedup
    Dedup -->|New URLs| Frontier
    Dedup -->|New Content| Storage
```

---

## 4. Componentes Principais

### URL Frontier (Fila de URLs)

**Desafio:** Gerenciar bilhões de URLs a serem crawleadas

**Solução:** Priority Queue com múltiplas filas

```python
class URLFrontier:
    def __init__(self):
        self.queues = {
            'high': PriorityQueue(),    # Sites importantes
            'medium': PriorityQueue(),
            'low': PriorityQueue()
        }
        self.seen_urls = BloomFilter(capacity=10**9)
    
    def add_url(self, url, priority='medium'):
        if url not in self.seen_urls:
            self.queues[priority].put(url)
            self.seen_urls.add(url)
    
    def get_next_url(self):
        # Priorizar high > medium > low
        for priority in ['high', 'medium', 'low']:
            if not self.queues[priority].empty():
                return self.queues[priority].get()
        return None
```

### Fetcher (Baixador de Páginas)

```python
import requests
from urllib.robotparser import RobotFileParser

class Fetcher:
    def __init__(self):
        self.robots_cache = {}
        self.rate_limiters = {}  # Por domínio
    
    def fetch(self, url):
        domain = extract_domain(url)
        
        # 1. Verificar robots.txt
        if not self.can_fetch(url, domain):
            return None
        
        # 2. Rate limiting por domínio
        self.rate_limiters[domain].wait_if_needed()
        
        # 3. Fazer requisição
        try:
            response = requests.get(
                url,
                headers={'User-Agent': 'MyBot/1.0'},
                timeout=10
            )
            return response.text
        except Exception as e:
            log_error(url, e)
            return None
    
    def can_fetch(self, url, domain):
        if domain not in self.robots_cache:
            robots_url = f"https://{domain}/robots.txt"
            rp = RobotFileParser()
            rp.set_url(robots_url)
            rp.read()
            self.robots_cache[domain] = rp
        
        return self.robots_cache[domain].can_fetch('MyBot', url)
```

### HTML Parser

```python
from bs4 import BeautifulSoup
from urllib.parse import urljoin

class HTMLParser:
    def parse(self, html, base_url):
        soup = BeautifulSoup(html, 'html.parser')
        
        # Extrair links
        links = []
        for a_tag in soup.find_all('a', href=True):
            absolute_url = urljoin(base_url, a_tag['href'])
            links.append(absolute_url)
        
        # Extrair conteúdo
        content = {
            'title': soup.title.string if soup.title else '',
            'text': soup.get_text(),
            'meta': self.extract_meta(soup),
            'links': links
        }
        
        return content
    
    def extract_meta(self, soup):
        meta = {}
        for tag in soup.find_all('meta'):
            if tag.get('name'):
                meta[tag['name']] = tag.get('content', '')
        return meta
```

---

## 5. Deduplicação

### Bloom Filter

```python
from pybloom_live import BloomFilter

class URLDeduplicator:
    def __init__(self):
        # Bloom filter para 1 bilhão de URLs
        self.bloom = BloomFilter(capacity=10**9, error_rate=0.001)
        self.exact_urls = set()  # Para URLs recentes
    
    def is_duplicate(self, url):
        # Normalizar URL
        normalized = self.normalize_url(url)
        
        # Verificar bloom filter (rápido, pode ter falsos positivos)
        if normalized not in self.bloom:
            self.bloom.add(normalized)
            return False
        
        # Verificar set exato (para URLs recentes)
        if normalized in self.exact_urls:
            return True
        
        self.exact_urls.add(normalized)
        return False
    
    def normalize_url(self, url):
        # Remover fragmentos, ordenar query params, etc.
        from urllib.parse import urlparse, parse_qs, urlencode
        
        parsed = urlparse(url)
        query = parse_qs(parsed.query)
        normalized_query = urlencode(sorted(query.items()))
        
        return f"{parsed.scheme}://{parsed.netloc}{parsed.path}?{normalized_query}"
```

### Content Fingerprinting (Simhash)

```python
import hashlib

def simhash(text, hash_bits=64):
    """Detectar conteúdo duplicado/similar"""
    tokens = text.split()
    v = [0] * hash_bits
    
    for token in tokens:
        h = int(hashlib.md5(token.encode()).hexdigest(), 16)
        for i in range(hash_bits):
            if h & (1 << i):
                v[i] += 1
            else:
                v[i] -= 1
    
    fingerprint = 0
    for i in range(hash_bits):
        if v[i] > 0:
            fingerprint |= (1 << i)
    
    return fingerprint

def hamming_distance(hash1, hash2):
    """Calcular similaridade entre dois hashes"""
    x = hash1 ^ hash2
    return bin(x).count('1')

# Uso
hash1 = simhash("This is a test document")
hash2 = simhash("This is a test document with minor changes")
distance = hamming_distance(hash1, hash2)
# Se distance < threshold (ex: 3), considerar duplicata
```

---

## 6. Politeness Policies

### 1. Rate Limiting por Domínio

```python
import time
from collections import defaultdict

class DomainRateLimiter:
    def __init__(self, requests_per_second=1):
        self.rps = requests_per_second
        self.last_request = defaultdict(float)
    
    def wait_if_needed(self, domain):
        now = time.time()
        time_since_last = now - self.last_request[domain]
        min_interval = 1.0 / self.rps
        
        if time_since_last < min_interval:
            sleep_time = min_interval - time_since_last
            time.sleep(sleep_time)
        
        self.last_request[domain] = time.time()
```

### 2. Respeitar robots.txt

```
# Exemplo de robots.txt
User-agent: *
Disallow: /admin/
Disallow: /private/
Crawl-delay: 10

User-agent: Googlebot
Disallow: /temp/
```

### 3. Identificação do Bot

```python
headers = {
    'User-Agent': 'MyBot/1.0 (+https://example.com/bot)',
    'From': 'bot@example.com'
}
```

---

## 7. DNS Resolution Optimization

**Problema:** Resolver DNS para cada URL é lento

**Solução:** DNS Cache

```python
import socket
from functools import lru_cache

class DNSResolver:
    def __init__(self):
        self.cache = {}
    
    @lru_cache(maxsize=10000)
    def resolve(self, domain):
        try:
            ip = socket.gethostbyname(domain)
            return ip
        except socket.gaierror:
            return None
```

---

## 8. Distributed Crawling

### Arquitetura Distribuída

```mermaid
flowchart TB
    Coordinator[Coordinator<br/>URL Distribution]
    
    subgraph Workers["Crawler Workers"]
        W1[Worker 1]
        W2[Worker 2]
        W3[Worker N]
    end
    
    subgraph Storage["Distributed Storage"]
        HDFS[(HDFS<br/>Raw Pages)]
        DB[(Cassandra<br/>Metadata)]
    end
    
    Coordinator --> W1 & W2 & W3
    W1 & W2 & W3 --> HDFS
    W1 & W2 & W3 --> DB
```

### Particionamento de URLs

```python
def get_worker_for_url(url, num_workers):
    domain = extract_domain(url)
    # Consistente: mesmo domínio sempre no mesmo worker
    return hash(domain) % num_workers
```

---

## 9. Escalabilidade

### Estimativas

```
1 bilhão de páginas
Tamanho médio: 100 KB
Total: 100 PB

Crawl rate: 1000 páginas/segundo
Tempo para crawlear 1B páginas: ~12 dias
```

### Otimizações

1. **Parallel Fetching**: Múltiplas threads/processos
2. **Batch Processing**: Processar URLs em lotes
3. **Compression**: Comprimir conteúdo armazenado
4. **Incremental Crawling**: Recrawlear apenas páginas modificadas

---

## 10. Perguntas de Entrevista

**1. Como você prioriza quais páginas crawlear primeiro?**
- PageRank/importância do site
- Frequência de atualização
- Profundidade do link

**2. Como você detecta loops infinitos?**
- Limite de profundidade
- Bloom filter de URLs visitadas
- Detectar padrões de URL (ex: calendários infinitos)

**3. Como você lida com sites dinâmicos (JavaScript)?**
- Headless browser (Puppeteer, Selenium)
- Renderizar JavaScript antes de parsear

**4. Como você escala para bilhões de páginas?**
- Distributed crawling
- Sharding por domínio
- Armazenamento distribuído (HDFS)

---

## Conclusão

Web Crawler é essencial para:
- ✅ Motores de busca (Google, Bing)
- ✅ Price monitoring
- ✅ SEO tools
- ✅ Data mining

**Empresas que perguntam:** Google, Microsoft, Amazon, Elastic
