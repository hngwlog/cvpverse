import express, { type ErrorRequestHandler } from 'express';
import { HEALTH_PATH, type HealthResponse } from '@cvpverse/shared';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get(HEALTH_PATH, (request, response) => {
    void request;
    const health: HealthResponse = { status: 'ok' };
    response.json(health);
  });

  app.use((request, response) => {
    void request;
    response.status(404).json({ error: 'Not found' });
  });

  const handleError: ErrorRequestHandler = (error, request, response, next) => {
    void request;
    if (response.headersSent) {
      next(error);
      return;
    }
    response.status(500).json({ error: 'Internal server error' });
  };
  app.use(handleError);

  return app;
}
