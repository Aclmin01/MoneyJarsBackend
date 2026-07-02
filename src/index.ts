import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import { parseBankNotification } from './services/bankParser';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const prisma = new PrismaClient();

app.use(cors());
app.use(express.json());

// ============================================================
// MIDDLEWARE: API Key authentication
// ============================================================
const authenticate = (req: Request, res: Response, next: NextFunction): void => {
  const apiKey = req.headers['x-api-key'] || req.query.apiKey;
  if (!apiKey || apiKey !== process.env.APP_SECRET_API_KEY) {
    res.status(401).json({ error: 'Unauthorized: Invalid API Key' });
    return;
  }
  next();
};

// ============================================================
// GET /api/health — Health check (no auth needed)
// ============================================================
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ============================================================
// POST /api/webhook/bank — iOS Shortcuts sends notification text here
// ============================================================
app.post('/api/webhook/bank', authenticate, async (req: Request, res: Response) => {
  try {
    const { message, bankName } = req.body;

    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'Field "message" is required and must be a string.' });
      return;
    }

    // Deduplicate: check if we already have this exact rawMessage in the last 5 minutes
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    const duplicate = await prisma.transaction.findFirst({
      where: {
        rawMessage: message.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim(),
        createdAt: { gte: fiveMinAgo },
      },
    });

    if (duplicate) {
      console.log(`[Bank Webhook] Duplicate ignored: "${message.substring(0, 40)}..."`);
      res.status(200).json({ status: 'duplicate', reason: 'Transaction already recorded within the last 5 minutes' });
      return;
    }

    // Parse the notification
    const parsedData = parseBankNotification(message);

    if (!parsedData) {
      console.log(`[Bank Webhook] Non-transaction ignored: "${message.substring(0, 50)}..."`);
      res.status(200).json({ status: 'ignored', reason: 'Not a valid bank transaction format' });
      return;
    }

    // Save to database
    const transaction = await prisma.transaction.create({
      data: {
        amount: parsedData.amount,
        type: parsedData.type,
        note: parsedData.note,
        rawMessage: parsedData.rawMessage,
        bankName: typeof bankName === 'string' && bankName.length > 0 ? bankName : 'Unknown Bank',
      },
    });

    console.log(`[Bank Webhook] ✅ Saved: ${transaction.type.toUpperCase()} ${transaction.amount.toLocaleString()} | ${transaction.note}`);

    res.status(201).json({ status: 'success', data: transaction });
  } catch (error) {
    console.error('[Bank Webhook] Error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ============================================================
// GET /api/transactions — React Native app fetches synced transactions
// ============================================================
app.get('/api/transactions', authenticate, async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    
    const transactions = await prisma.transaction.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json({ data: transactions, count: transactions.length });
  } catch (error) {
    console.error('[GET /api/transactions] Error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ============================================================
// DELETE /api/transactions/:id — Delete a specific transaction
// ============================================================
app.delete('/api/transactions/:id', authenticate, async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    
    const existing = await prisma.transaction.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }

    await prisma.transaction.delete({ where: { id } });
    console.log(`[DELETE] Transaction ${id} deleted.`);

    res.json({ status: 'deleted', id });
  } catch (error) {
    console.error('[DELETE /api/transactions] Error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ============================================================
// START SERVER
// ============================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🚀 MoneyJars Bank Sync Backend`);
  console.log(`   Running on http://localhost:${PORT}`);
  console.log(`   Health: GET /api/health`);
  console.log(`   Webhook: POST /api/webhook/bank`);
  console.log(`   Transactions: GET /api/transactions`);
  console.log(`   Delete: DELETE /api/transactions/:id`);
  console.log(`🔒 API Key protection: ACTIVE\n`);
});
