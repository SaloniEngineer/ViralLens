import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { loginUser, signupUser } from '../services/authService.js';

export const signupSchema = z.object({
  email: z.string().email('Valid email is required').max(200),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export async function signup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await signupUser(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await loginUser(req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response): Promise<void> {
  res.status(200).json({ user: req.user });
}
