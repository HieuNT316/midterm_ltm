# MistVPN Extension - Demo Version

This is a demo version of the MistVPN Chrome extension without authentication.

## Quick Start

### 1. Start the Backend

```bash
cd backend
yarn start:dev
```

The backend will run on `http://localhost:3000`

### 2. Build the Extension

```bash
cd extension
yarn dev
```

### 3. Load Extension in Chrome

1. Open Chrome and go to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked"
4. Select the folder: `extension/build/chrome-mv3-dev`

### 4. Test the Extension

1. Click the MistVPN icon in Chrome toolbar
2. Select a server from the dropdown
3. Click "Connect" button
4. Your IP should change after connection
5. Click "Disconnect" to restore normal connection

## Features

- Server selection dropdown
- Connect/Disconnect toggle
- Real-time IP display
- Connection status indicator
- Clean, modern UI

## Tech Stack

- **Framework**: Plasmo 0.90.5
- **UI**: React 18.2
- **State**: Zustand
- **API**: Chrome Proxy API
- **Backend**: NestJS

## Note

This is a demo version for testing purposes. Production version will include:

- User authentication
- Encrypted connections
- Session management
- Usage analytics

---

For Plasmo documentation, [visit the official docs](https://docs.plasmo.com/)
