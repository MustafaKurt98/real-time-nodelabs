### .env file

```env
NODE_ENV=development
PORT=3000
MONGODB_URI=mongodb://localhost:27017/realtime-chat
JWT_SECRET=mY$uP3r$3cR3tn0d3L48sK3yF0rAcC3ssT0k3n2025!
JWT_REFRESH_SECRET=mY$uP3r$3cR3tn0d3L48sR3fR3shT0k3nK3y2025!
JWT_EXPIRE_TIME=1h
JWT_REFRESH_EXPIRE_TIME=7d
REDIS_URL=redis://localhost:6379
RABBITMQ_URL=amqp://localhost
ELASTICSEARCH_URL=http://localhost:9200
```


#### Redis

```bash
# macOS
brew services start redis


redis-server

# Windows
redis-server.exe
```

#### RabbitMQ

```bash
# macOS
brew services start rabbitmq


rabbitmq-server

# Windows
rabbitmq-server.bat
```

#### Elasticsearch

```bash
# Docker
docker run -d --name elasticsearch -p 9200:9200 -e "discovery.type=single-node" -e "xpack.security.enabled=false" elasticsearch:8.8.0


brew services start elasticsearch
```

```bash

mongosh --eval "db.runCommand('ping')"

# Redis
redis-cli ping

# RabbitMQ
curl -i -u guest:guest http://localhost:15672/api/overview

# Elasticsearch
curl http://localhost:9200
```


```bash
node server.js
# veya npm ile
npm start
```


### Uygulama Testi

- **Web Arayüzü:** http://localhost:3000
- **API Dokümantasyonu:** http://localhost:3000/api-docs



### Servisleri Durdurma:

```bash
brew services stop mongodb-community redis rabbitmq elasticsearch

# Manuel
pkill mongod
pkill redis-server
pkill rabbitmq-server
docker stop elasticsearch
```

## 🌐 API Endpoints


### Auth

- `POST /api/auth/register` - Kullanıcı kaydı
- `POST /api/auth/login` - Kullanıcı girişi
- `POST /api/auth/refresh` - Token yenileme
- `POST /api/auth/logout` - Çıkış
- `GET /api/auth/me` - Profil bilgileri

### User

- `GET /api/user/list` - Kullanıcı listesi

### Chat

- `POST /api/messages/send` - Mesaj gönder
- `GET /api/messages/conversation-with/:userId` - Konuşma getir
- `GET /api/messages/conversations/:conversationId` - Mesaj geçmişi

### Search

- `GET /api/search/messages` - Mesaj arama
- `GET /api/search/users` - Kullanıcı arama


### Cron Job Test Etme

- **Mesaj Planlama:** Her 5 dakika (Production: Gece 02:00)
- **Kuyruk İşleyici:** Her 30 saniye (Production: Her dakika)

### Loglama

- `combined.log` - Genel loglar
- `error.log` - Sadece hatalar

### API Dokümantasyonu

Swagger UI: `http://localhost:3000/api-docs`
