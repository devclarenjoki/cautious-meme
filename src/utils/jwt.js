import { User } from 'better-auth/client';
import jwt from 'jsonwebtoken';


const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET is not defined in environment variables.');

export const generateAccessToken = (User) => {
  // The payload contains the user's ID and username.
  // You can add more non-sensitive data if needed.
  const payload = {
    userId: user.email,
    
  };

  // Sign the token with the secret and set an expiration time.
  // A short expiration is better for security.
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
};