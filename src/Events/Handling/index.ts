import { Socket } from 'socket.io';

import { introduction } from '../Lifecycle/Introduction';
import { awaitIntroduction, type Identity } from '../../Handshake';
import * as messageHandlers from './messageHandler';
import * as proxyHandlers from './proxyHanlder';
import * as askingResourceHandlers from './askResource';
import * as chatEvents from './chatEvents';
import * as eventForwarding from './forwardEvent';
import * as panelModuleCommand from './panelModuleCommand';
import * as panelProxySubscription from './panelProxySubscription';

export const registerSocketEventHandlers = (socket: Socket, withPanel = true) => {
	const identity: Identity | undefined = socket.data.identity;
	if (!identity) return socket.disconnect(true);
	awaitIntroduction(socket, input => {
		if (
			input?.role !== identity.role ||
			input.name !== identity.name ||
			(input.namespace ?? 'default') !== identity.namespace ||
			(identity.role === 'handler' &&
				(!Array.isArray(input.methods) ||
					!input.methods.every((method: unknown) => typeof method === 'string') ||
					(input.aliases !== undefined && !Array.isArray(input.aliases)))) ||
			(identity.panel && (input.methods.length || input.aliases?.length))
		) {
			socket.disconnect(true);
			return;
		}
		introduction(socket)(input);
		Object.entries({
			...messageHandlers,
			...proxyHandlers,
			...askingResourceHandlers,
			...chatEvents,
			...eventForwarding,
			...(withPanel && identity.panel
				? { ...panelModuleCommand, ...panelProxySubscription }
				: {}),
		}).forEach(([evName, handler]) => {
			socket.on(evName, handler(socket));
		});
	});
};
