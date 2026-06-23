#!/bin/bash

#npm install -g pm2 --registry=https://registry.npmmirror.com
cd /app
pm2 start pm2.json
npm run pm2
#npm run dev
