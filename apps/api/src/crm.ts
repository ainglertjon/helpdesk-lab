// Accounts (labs), contacts and assets (installed instruments).
import type { Prisma } from "@prisma/client";
import { prisma } from "./db.js";
import { presentMany } from "./tickets.js";

const OPEN = { notIn: ["resolved", "closed", "cancelled"] };

export async function listAccounts() {
  const rows = await prisma.account.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { contacts: true, assets: true, tickets: { where: { state: OPEN } } } } },
  });
  return rows.map(({ _count, ...a }) => ({ ...a, contactCount: _count.contacts, assetCount: _count.assets, openTicketCount: _count.tickets }));
}

export async function getAccount(id: string) {
  const a = await prisma.account.findUnique({
    where: { id },
    include: { contacts: { orderBy: { name: "asc" } }, assets: { orderBy: { serialNumber: "asc" } } },
  });
  if (!a) return null;
  const tickets = await presentMany({ accountId: id });
  return { ...a, tickets };
}

export async function createAccount(data: Prisma.AccountCreateInput) {
  return (await prisma.account.create({ data })).id;
}

export async function listContacts() {
  return prisma.contact.findMany({ orderBy: { name: "asc" }, include: { account: { select: { id: true, name: true } } } });
}

export async function createContact(data: { accountId: string; name: string; email: string; phone?: string | null; role: string }) {
  return (await prisma.contact.create({ data })).id;
}

export async function listAssets() {
  return prisma.asset.findMany({ orderBy: [{ account: { name: "asc" } }, { serialNumber: "asc" }], include: { account: { select: { id: true, name: true } } } });
}

export async function getAsset(id: string) {
  const a = await prisma.asset.findUnique({ where: { id }, include: { account: { select: { id: true, name: true, tier: true } } } });
  if (!a) return null;
  const tickets = await presentMany({ assetId: id });
  return { ...a, tickets };
}

export async function createAsset(data: { accountId: string; productLine: string; model: string; serialNumber: string; udiDi?: string | null; location?: string | null; installedAt?: Date | null; warrantyEnd?: Date | null }) {
  return (await prisma.asset.create({ data })).id;
}

export async function setAssetStatus(id: string, status: string) {
  await prisma.asset.update({ where: { id }, data: { status } });
}

/** Small lists for pickers on ticket forms. */
export async function directory() {
  const [accounts, contacts, assets] = await Promise.all([
    prisma.account.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, tier: true } }),
    prisma.contact.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, email: true, accountId: true } }),
    prisma.asset.findMany({ where: { status: { not: "decommissioned" } }, orderBy: { serialNumber: "asc" }, select: { id: true, model: true, serialNumber: true, productLine: true, accountId: true } }),
  ]);
  return { accounts, contacts, assets };
}
