import type { Server, Socket } from 'socket.io';
import { verifyPayload } from './Util';

export type Identity = {
	name: string;
	namespace: string;
	role: 'boundary' | 'handler';
	panel?: boolean;
};

export function rejectHandshake(socket: Socket, next: (error: Error) => void) {
	next(new Error('Autenticação recusada.'));
	// Let Socket.IO flush CONNECT_ERROR, then close even a non-cooperative client.
	setImmediate(() => socket.conn.close());
}

export function authenticateServices(io: Server, allowPanel = false) {
	io.use((socket, next) => {
		const auth = socket.handshake.auth;
		socket.handshake.auth = {};
		let identity: Identity | undefined;
		try {
			if (allowPanel && typeof auth.panelSignature === 'string') {
				const panel = {
					aliases: [],
					methods: [],
					name: 'kozz-gw-panel',
					role: 'handler',
				} as const;
				if (verifyPayload(panel, auth.panelSignature))
					identity = {
						name: panel.name,
						role: panel.role,
						namespace: 'default',
						panel: true,
					};
			} else {
				const { role, name, namespace, signature } = auth;
				const challenge = Reflect.get(socket.conn, 'id');
				if (typeof challenge !== 'string' || !challenge)
					return rejectHandshake(socket, next);
				const proof = {
					purpose: 'kozz-handshake',
					challenge,
					role,
					name,
					namespace,
				};
				if (
					(role === 'handler' || role === 'boundary') &&
					typeof name === 'string' &&
					name.trim() &&
					name !== 'kozz-gw-panel' &&
					typeof namespace === 'string' &&
					namespace.trim() &&
					typeof signature === 'string' &&
					verifyPayload(proof, signature)
				)
					identity = { role, name, namespace };
			}
		} catch {
			// Malformed input or missing trust anchor: fail closed.
		}
		if (!identity) return rejectHandshake(socket, next);
		socket.data.identity = identity;
		next();
	});
}

export function awaitIntroduction(socket: Socket, register: (input: any) => void) {
	const timeout = setTimeout(() => socket.disconnect(true), 5000);
	socket.once('disconnect', () => clearTimeout(timeout));
	socket.once('introduction', input => {
		clearTimeout(timeout);
		socket.on('introduction', () => socket.disconnect(true));
		try {
			register(input);
		} catch {
			socket.disconnect(true);
		}
	});
}
