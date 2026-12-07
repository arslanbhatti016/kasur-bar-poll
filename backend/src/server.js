import { app } from './app.js';
import { config } from './config.js';
app.listen(config.port, () => console.log(`KBA poll API listening on ${config.port}`));
