# MistVPN

Monorepo cho MistVPN - VPN service với backend API và browser extension.

## Cấu trúc dự án

```
MistVPN/
├── backend/          # NestJS backend API
├── extension/        # Plasmo browser extension
└── README.md
```

## Yêu cầu hệ thống

- Node.js >= 18
- Yarn

## Cài đặt

### Cài đặt toàn bộ dự án

```bash
# Cài đặt dependencies cho backend
cd backend
yarn install

# Cài đặt dependencies cho extension
cd ../extension
yarn install
```

## Development

### Backend (NestJS)

```bash
cd backend

# Development mode
yarn start:dev

# Production mode
yarn start:prod

# Run tests
yarn test
```

Backend sẽ chạy tại `http://localhost:3000` (hoặc port được cấu hình).

### Extension (Plasmo)

```bash
cd extension

# Development mode
yarn dev

# Build production
yarn build
```

Load extension từ thư mục `build/chrome-mv3-dev` trong Chrome để test.

## Scripts

### Backend

- `yarn start:dev` - Chạy backend ở development mode với hot-reload
- `yarn start:prod` - Chạy backend ở production mode
- `yarn test` - Chạy unit tests
- `yarn test:e2e` - Chạy e2e tests

### Extension

- `yarn dev` - Build extension ở development mode
- `yarn build` - Build extension ở production mode

## Technology Stack

### Backend

- **Framework**: NestJS
- **Runtime**: Node.js
- **Language**: TypeScript

### Extension

- **Framework**: Plasmo
- **Language**: TypeScript
- **Target**: Chrome/Firefox/Edge

## Deployment

### Backend

Xem [backend deployment documentation](./backend/README.md) để biết thêm chi tiết.

### Extension

Xem [extension submission guide](./extension/README.md) để biết cách publish lên webstores.

## License

MIT
