import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { BadRequestError } from '../utils/errors.js';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(
        new BadRequestError('Invalid request payload', 'VALIDATION_ERROR', {
          fields: result.error.flatten().fieldErrors,
        })
      );
      return;
    }
    req.body = result.data;
    next();
  };
}
