import type { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import path from 'node:path';
import type { Server } from 'socket.io';
import { getCommandAlias, getHandlerByName } from './Handlers';
import { awaitIntroduction, rejectHandshake } from './Handshake';
import { introduction } from './Events/Lifecycle/Introduction';
import { bindAutomation } from './ModuleAutomation';

type Grant = { id: string; digest: string; namespace: string; boundary: string };
let db: DatabaseSync | undefined;

function current(grant: Grant) {
	try {
		if (!db) {
			const root = process.env.KOZZ_CONNECT_DATA_DIR || '.runtime/tenant-activation';
			const sqlite: typeof import('node:sqlite') = require('node:sqlite');
			db = new sqlite.DatabaseSync(path.resolve(root, 'activations.sqlite'), {
				readOnly: true,
			});
			db.exec('PRAGMA busy_timeout=100');
		}
		const row = db
			.prepare(
				`SELECT activation_id FROM gateway_module_tokens
			WHERE id=? AND digest=? AND paid_through>?`
			)
			.get(grant.id, grant.digest, Date.now()) as
			{ activation_id: string } | undefined;
		if (!row) return false;
		const namespace = 'tenant-' + row.activation_id;
		if (grant.namespace && grant.namespace !== namespace) return false;
		grant.namespace = namespace;
		grant.boundary = 'kozz-zapo-' + row.activation_id;
		return true;
	} catch {
		return false;
	}
}

export function configureExternalModules(io: Server) {
	io.use((socket, next) => {
		const token = socket.handshake.auth?.token;
		socket.handshake.auth = {};
		const id =
			typeof token === 'string' &&
			token.match(/^kzm_([a-f0-9-]{36})\.[A-Za-z0-9_-]{43}$/)?.[1];
		if (!id || id !== socket.handshake.headers['x-connect-key-id'])
			return rejectHandshake(socket, next);
		const grant: Grant = {
			id,
			digest: createHash('sha256').update(token).digest('hex'),
			namespace: '',
			boundary: '',
		};
		if (!current(grant)) return rejectHandshake(socket, next);
		socket.data.grant = grant;
		next();
	});
	io.on('connection', socket => {
		const grant: Grant = socket.data.grant;
		awaitIntroduction(socket, input => {
			const { name, methods, role, aliases, namespace = grant.namespace } = input;
			const validName = (value: unknown) =>
				typeof value === 'string' &&
				/^ext-[a-z0-9][a-z0-9-]{0,58}$/.test(value) &&
				!getHandlerByName(value, namespace) &&
				!getCommandAlias(value, namespace);
			if (
				role !== 'handler' ||
				namespace !== grant.namespace ||
				!validName(name) ||
				!Array.isArray(aliases) ||
				!aliases.every(
					a =>
						validName(a?.name) &&
						a.name !== name &&
						a.target &&
						(!a.target.module || a.target.module === name) &&
						(!a.target.method || typeof a.target.method === 'string') &&
						(!a.target.immediateArg || typeof a.target.immediateArg === 'string')
				) ||
				!Array.isArray(methods) ||
				!methods.every(m => typeof m === 'string' && /^[a-z0-9_-]{1,64}$/.test(m)) ||
				!current(grant)
			) {
				socket.emit('introduction_ack', {
					success: false,
					error: 'Registro não autorizado.',
				});
				socket.disconnect(true);
				return;
			}
			// Recheck deliveries too, including events queued before the next sweep.
			socket.data.canDeliver = () => {
				if (current(grant)) return true;
				socket.disconnect(true);
				return false;
			};
			socket.use((_, next) => {
				if (current(grant)) next();
				else socket.disconnect(true);
			});
			introduction(socket)({ role, name, methods, aliases, namespace });
			bindAutomation(socket, name, namespace, grant.boundary);
		});
	});
	const sweep = setInterval(() => {
		for (const socket of io.sockets.sockets.values())
			if (!current(socket.data.grant)) socket.disconnect(true);
	}, 5000);
	sweep.unref();
	io.engine.once('close', () => clearInterval(sweep));
}
