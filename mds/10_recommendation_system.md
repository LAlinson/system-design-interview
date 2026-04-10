# System Design: Recommendation System (Netflix/YouTube)

## 1. Introdução

Um **Recommendation System** sugere conteúdo personalizado para usuários baseado em comportamento, preferências e padrões de outros usuários similares.

**Exemplos:** Netflix (filmes/séries), YouTube (vídeos), Amazon (produtos), Spotify (músicas)

---

## 2. Requisitos

### Funcionais
1. **Recomendações personalizadas** para cada usuário
2. **Trending/Popular** (não personalizado)
3. **Similar items** ("Você também pode gostar")
4. **Real-time updates** baseado em interações
5. **Explicabilidade** ("Porque você assistiu X")
6. **Diversidade** (não apenas um tipo de conteúdo)

### Não-Funcionais
1. **Baixa Latência**: Recomendações em < 100ms
2. **Escalabilidade**: Milhões de usuários
3. **Freshness**: Incorporar novos dados rapidamente
4. **Accuracy**: Alta taxa de cliques/conversão

---

## 3. Tipos de Recomendação

### 1. Collaborative Filtering

**Conceito:** "Usuários similares gostam de itens similares"

#### User-Based Collaborative Filtering

```python
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

class UserBasedCF:
    def __init__(self, ratings_matrix):
        # ratings_matrix: users × items
        self.ratings = ratings_matrix
        self.user_similarity = self.compute_similarity()
    
    def compute_similarity(self):
        # Calcular similaridade entre usuários
        return cosine_similarity(self.ratings)
    
    def recommend(self, user_id, n=10):
        # Encontrar usuários similares
        similar_users = self.user_similarity[user_id]
        
        # Pegar top K usuários mais similares
        top_k_users = np.argsort(similar_users)[-11:-1]  # Excluir o próprio usuário
        
        # Calcular score para cada item
        user_ratings = self.ratings[user_id]
        scores = np.zeros(self.ratings.shape[1])
        
        for similar_user in top_k_users:
            similarity = similar_users[similar_user]
            similar_user_ratings = self.ratings[similar_user]
            
            # Itens que usuário similar gostou mas usuário atual não viu
            unseen_items = (user_ratings == 0) & (similar_user_ratings > 0)
            scores[unseen_items] += similarity * similar_user_ratings[unseen_items]
        
        # Retornar top N itens
        top_items = np.argsort(scores)[-n:][::-1]
        return top_items
```

#### Item-Based Collaborative Filtering

```python
class ItemBasedCF:
    def __init__(self, ratings_matrix):
        # ratings_matrix: users × items
        self.ratings = ratings_matrix
        # Transpor para calcular similaridade entre itens
        self.item_similarity = cosine_similarity(ratings_matrix.T)
    
    def recommend(self, user_id, n=10):
        user_ratings = self.ratings[user_id]
        
        # Itens que usuário já interagiu
        rated_items = np.where(user_ratings > 0)[0]
        
        # Calcular score para cada item não visto
        scores = np.zeros(self.ratings.shape[1])
        
        for item in rated_items:
            # Itens similares
            similar_items = self.item_similarity[item]
            
            # Ponderar por rating do usuário
            scores += similar_items * user_ratings[item]
        
        # Remover itens já vistos
        scores[rated_items] = 0
        
        # Top N
        top_items = np.argsort(scores)[-n:][::-1]
        return top_items
```

**Vantagens:**
- ✅ Não precisa de features dos itens
- ✅ Descobre padrões inesperados

**Desvantagens:**
- ❌ Cold start problem (novos usuários/itens)
- ❌ Sparsity (matriz muito esparsa)

---

### 2. Content-Based Filtering

**Conceito:** Recomendar itens similares aos que usuário gostou

```python
from sklearn.feature_extraction.text import TfidfVectorizer

class ContentBasedRecommender:
    def __init__(self, items_df):
        # items_df: DataFrame com features dos itens
        self.items = items_df
        
        # Criar features de texto (ex: descrição, tags)
        self.vectorizer = TfidfVectorizer(max_features=1000)
        self.item_features = self.vectorizer.fit_transform(
            items_df['description'] + ' ' + items_df['tags']
        )
        
        # Similaridade entre itens
        self.item_similarity = cosine_similarity(self.item_features)
    
    def recommend(self, user_id, user_history, n=10):
        # Itens que usuário gostou
        liked_items = user_history[user_history['rating'] >= 4]['item_id']
        
        # Calcular score baseado em itens similares
        scores = np.zeros(len(self.items))
        
        for item_id in liked_items:
            scores += self.item_similarity[item_id]
        
        # Remover itens já vistos
        seen_items = user_history['item_id']
        scores[seen_items] = 0
        
        # Top N
        top_items = np.argsort(scores)[-n:][::-1]
        return top_items
```

**Vantagens:**
- ✅ Não precisa de dados de outros usuários
- ✅ Funciona para novos itens
- ✅ Explicável

**Desvantagens:**
- ❌ Limitado às features disponíveis
- ❌ Falta de serendipity (sempre similar)

---

### 3. Matrix Factorization (SVD)

**Conceito:** Decompor matriz de ratings em fatores latentes

```python
from scipy.sparse.linalg import svds

class MatrixFactorization:
    def __init__(self, ratings_matrix, n_factors=50):
        self.ratings = ratings_matrix
        self.n_factors = n_factors
        
        # SVD: R ≈ U × Σ × V^T
        U, sigma, Vt = svds(ratings_matrix, k=n_factors)
        
        self.user_factors = U
        self.item_factors = Vt.T
        self.sigma = np.diag(sigma)
    
    def predict_rating(self, user_id, item_id):
        # Predizer rating
        prediction = np.dot(
            np.dot(self.user_factors[user_id], self.sigma),
            self.item_factors[item_id]
        )
        return prediction
    
    def recommend(self, user_id, n=10):
        # Predizer ratings para todos os itens
        user_vector = self.user_factors[user_id]
        predictions = np.dot(np.dot(user_vector, self.sigma), self.item_factors.T)
        
        # Remover itens já vistos
        seen_items = np.where(self.ratings[user_id] > 0)[0]
        predictions[seen_items] = -np.inf
        
        # Top N
        top_items = np.argsort(predictions)[-n:][::-1]
        return top_items
```

---

### 4. Deep Learning (Neural Collaborative Filtering)

```python
import tensorflow as tf

class NeuralCF:
    def __init__(self, n_users, n_items, embedding_dim=50):
        # User embedding
        user_input = tf.keras.layers.Input(shape=(1,))
        user_embedding = tf.keras.layers.Embedding(
            n_users, embedding_dim
        )(user_input)
        user_vec = tf.keras.layers.Flatten()(user_embedding)
        
        # Item embedding
        item_input = tf.keras.layers.Input(shape=(1,))
        item_embedding = tf.keras.layers.Embedding(
            n_items, embedding_dim
        )(item_input)
        item_vec = tf.keras.layers.Flatten()(item_embedding)
        
        # Concatenar
        concat = tf.keras.layers.Concatenate()([user_vec, item_vec])
        
        # Dense layers
        dense1 = tf.keras.layers.Dense(128, activation='relu')(concat)
        dense2 = tf.keras.layers.Dense(64, activation='relu')(dense1)
        output = tf.keras.layers.Dense(1, activation='sigmoid')(dense2)
        
        self.model = tf.keras.Model(
            inputs=[user_input, item_input],
            outputs=output
        )
        
        self.model.compile(
            optimizer='adam',
            loss='binary_crossentropy',
            metrics=['accuracy']
        )
    
    def train(self, user_ids, item_ids, ratings, epochs=10):
        self.model.fit(
            [user_ids, item_ids],
            ratings,
            epochs=epochs,
            batch_size=256
        )
    
    def predict(self, user_id, item_ids):
        user_ids = np.array([user_id] * len(item_ids))
        predictions = self.model.predict([user_ids, item_ids])
        return predictions.flatten()
```

---

## 4. Arquitetura

```mermaid
flowchart TB
    subgraph DataCollection["Data Collection"]
        Events[User Events<br/>views, clicks, ratings]
        Kafka[Kafka]
    end
    
    subgraph OfflineTraining["Offline Training"]
        DataWarehouse[(Data Warehouse<br/>Historical Data)]
        MLPipeline[ML Training Pipeline<br/>Spark]
        Models[(Model Store<br/>S3)]
    end
    
    subgraph OnlineServing["Online Serving"]
        API[Recommendation API]
        ModelServer[Model Server<br/>TensorFlow Serving]
        Cache[(Redis Cache<br/>Pre-computed Recs)]
    end
    
    subgraph Features["Feature Store"]
        UserFeatures[(User Features)]
        ItemFeatures[(Item Features)]
    end
    
    Events --> Kafka
    Kafka --> DataWarehouse
    
    DataWarehouse --> MLPipeline
    MLPipeline --> Models
    
    Models --> ModelServer
    
    API --> Cache
    Cache -.->|Cache miss| ModelServer
    
    ModelServer --> UserFeatures
    ModelServer --> ItemFeatures
```

---

## 5. Two-Tower Model (Candidate Generation + Ranking)

### Stage 1: Candidate Generation

```python
class CandidateGenerator:
    def generate_candidates(self, user_id, n_candidates=1000):
        candidates = []
        
        # 1. Collaborative filtering (500 candidatos)
        cf_candidates = self.collaborative_filtering(user_id, n=500)
        candidates.extend(cf_candidates)
        
        # 2. Content-based (300 candidatos)
        cb_candidates = self.content_based(user_id, n=300)
        candidates.extend(cb_candidates)
        
        # 3. Trending/Popular (200 candidatos)
        trending = self.get_trending(n=200)
        candidates.extend(trending)
        
        # Remover duplicatas
        candidates = list(set(candidates))
        
        return candidates[:n_candidates]
```

### Stage 2: Ranking

```python
class Ranker:
    def __init__(self, model):
        self.model = model  # Deep learning model
    
    def rank(self, user_id, candidates):
        # Buscar features
        user_features = self.get_user_features(user_id)
        item_features = self.get_item_features(candidates)
        
        # Predizer score para cada candidato
        scores = []
        for item_id in candidates:
            features = self.combine_features(user_features, item_features[item_id])
            score = self.model.predict(features)
            scores.append((item_id, score))
        
        # Ordenar por score
        ranked = sorted(scores, key=lambda x: x[1], reverse=True)
        
        return [item_id for item_id, score in ranked]
```

---

## 6. Real-time Personalization

```python
class RealtimeRecommender:
    def __init__(self):
        self.session_cache = {}
    
    def update_session(self, user_id, item_id, action):
        """Atualizar baseado em ação recente"""
        if user_id not in self.session_cache:
            self.session_cache[user_id] = []
        
        self.session_cache[user_id].append({
            'item_id': item_id,
            'action': action,  # 'view', 'click', 'like'
            'timestamp': time.time()
        })
        
        # Manter apenas últimas 50 ações
        self.session_cache[user_id] = self.session_cache[user_id][-50:]
    
    def get_recommendations(self, user_id):
        # Combinar recomendações offline + session-based
        
        # 1. Recomendações offline (pré-computadas)
        offline_recs = redis.get(f"recs:user:{user_id}")
        
        # 2. Boost baseado em sessão recente
        session = self.session_cache.get(user_id, [])
        
        if session:
            recent_items = [s['item_id'] for s in session[-5:]]
            similar_items = self.get_similar_items(recent_items)
            
            # Combinar e re-rankear
            combined = self.merge_and_rerank(offline_recs, similar_items)
            return combined
        
        return offline_recs
```

---

## 7. Evaluation Metrics

```python
def precision_at_k(recommended, relevant, k=10):
    """Precisão: % de itens recomendados que são relevantes"""
    recommended_k = recommended[:k]
    relevant_set = set(relevant)
    
    hits = len([item for item in recommended_k if item in relevant_set])
    return hits / k

def recall_at_k(recommended, relevant, k=10):
    """Recall: % de itens relevantes que foram recomendados"""
    recommended_k = recommended[:k]
    relevant_set = set(relevant)
    
    hits = len([item for item in recommended_k if item in relevant_set])
    return hits / len(relevant_set) if relevant_set else 0

def ndcg_at_k(recommended, relevant_scores, k=10):
    """Normalized Discounted Cumulative Gain"""
    recommended_k = recommended[:k]
    
    # DCG
    dcg = sum([
        relevant_scores.get(item, 0) / np.log2(i + 2)
        for i, item in enumerate(recommended_k)
    ])
    
    # IDCG (ideal DCG)
    ideal = sorted(relevant_scores.values(), reverse=True)[:k]
    idcg = sum([score / np.log2(i + 2) for i, score in enumerate(ideal)])
    
    return dcg / idcg if idcg > 0 else 0
```

---

## 8. A/B Testing

```python
class ABTestFramework:
    def assign_variant(self, user_id):
        # Hash consistente para atribuir variante
        hash_value = hash(f"{user_id}_experiment_1")
        
        if hash_value % 100 < 50:
            return 'control'  # Algoritmo atual
        else:
            return 'treatment'  # Novo algoritmo
    
    def get_recommendations(self, user_id):
        variant = self.assign_variant(user_id)
        
        if variant == 'control':
            recs = self.baseline_recommender.recommend(user_id)
        else:
            recs = self.new_recommender.recommend(user_id)
        
        # Log para análise
        self.log_experiment(user_id, variant, recs)
        
        return recs
    
    def analyze_results(self):
        # Comparar métricas entre variantes
        control_ctr = self.get_ctr('control')
        treatment_ctr = self.get_ctr('treatment')
        
        # Teste estatístico
        p_value = self.statistical_test(control_ctr, treatment_ctr)
        
        return {
            'control_ctr': control_ctr,
            'treatment_ctr': treatment_ctr,
            'lift': (treatment_ctr - control_ctr) / control_ctr,
            'p_value': p_value,
            'significant': p_value < 0.05
        }
```

---

## 9. Escalabilidade

### Batch Pre-computation

```python
# Spark job (roda diariamente)
def precompute_recommendations():
    # Para cada usuário
    for user_id in all_users:
        # Gerar recomendações
        recommendations = recommender.recommend(user_id, n=100)
        
        # Cachear no Redis
        redis.setex(
            f"recs:user:{user_id}",
            86400,  # 24 horas
            json.dumps(recommendations)
        )
```

### Approximate Nearest Neighbors (ANN)

```python
import faiss

class FAISSRecommender:
    def __init__(self, item_embeddings):
        # item_embeddings: matriz N × D (N itens, D dimensões)
        self.embeddings = item_embeddings
        
        # Criar índice FAISS
        dimension = item_embeddings.shape[1]
        self.index = faiss.IndexFlatL2(dimension)
        self.index.add(item_embeddings)
    
    def find_similar_items(self, item_id, k=10):
        # Buscar K itens mais similares
        query = self.embeddings[item_id:item_id+1]
        distances, indices = self.index.search(query, k+1)
        
        # Remover o próprio item
        return indices[0][1:]
```

---

## 10. Perguntas de Entrevista

**1. Collaborative Filtering vs Content-Based?**
- CF: Baseado em comportamento de usuários similares
- CB: Baseado em features dos itens
- Híbrido combina ambos

**2. Como resolver cold start?**
- Novos usuários: Popular items, onboarding quiz
- Novos itens: Content-based, editorial picks
- Hybrid approaches

**3. Como avaliar qualidade das recomendações?**
- Offline: Precision@K, Recall@K, NDCG
- Online: CTR, conversion rate, engagement time
- A/B testing

**4. Como escalar para milhões de usuários?**
- Batch pre-computation
- Approximate nearest neighbors (FAISS)
- Caching (Redis)
- Two-tower model (candidate generation + ranking)

---

## Conclusão

Recommendation System cobre:
- ✅ Collaborative filtering
- ✅ Content-based filtering
- ✅ Matrix factorization
- ✅ Deep learning models
- ✅ Real-time personalization
- ✅ A/B testing

**Empresas:** Netflix, YouTube, Amazon, Spotify, TikTok
