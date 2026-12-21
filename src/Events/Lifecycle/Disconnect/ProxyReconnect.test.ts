import { EventEmitter } from 'node:events';
import type { Socket } from 'socket.io';
import { expect, it, vi } from 'vitest';
import { request_proxy } from '../../Handling/proxyHanlder';
import { getAllProxies } from 'src/Proxies';
import { introduction } from '../Introduction';

vi.mock('src/Util', async importOriginal => ({
	...(await importOriginal<typeof import('src/Util')>()),
	verifyPayload: () => true,
}));

class TestSocket extends EventEmitter {
	constructor(readonly id: string) {
		super();
	}
	get socket() {
		return this as unknown as Socket;
	}
}

it.each(['handler', 'boundary'] as const)(
	'keeps a proxy active when the replaced %s connection closes',
	role => {
		const namespace = `reconnect-${role}`;
		const boundary = {
			name: 'kozz-zapo',
			role: 'boundary',
			namespace,
			platform: 'Baileys',
			OS: 'linux',
			signature: 'test',
		} as const;
		const handler = {
			name: 'antitodos',
			role: 'handler' as const,
			namespace,
			methods: ['default'],
			signature: 'test',
		};
		const originalBoundary = new TestSocket(`${namespace}-boundary`);
		const originalHandler = new TestSocket(`${namespace}-handler`);
		const replacement = new TestSocket(`${namespace}-replacement`);
		const payload = { source: { boundary: boundary.name, chats: '*' as const } };

		introduction(originalBoundary.socket)({ ...boundary });
		introduction(originalHandler.socket)(handler);
		request_proxy(originalHandler.socket)(payload);

		if (role === 'handler') {
			introduction(replacement.socket)(handler);
			request_proxy(replacement.socket)(payload);
			originalHandler.emit('disconnecting');
		} else {
			introduction(replacement.socket)({ ...boundary });
			originalBoundary.emit('disconnecting');
		}
		expect(getAllProxies(namespace)).toMatchObject([{ status: 'active' }]);

		replacement.emit('disconnecting');
		expect(getAllProxies(namespace)).toMatchObject([
			{ status: role === 'handler' ? 'pending_subscriber' : 'pending_boundary' },
		]);
	}
);
