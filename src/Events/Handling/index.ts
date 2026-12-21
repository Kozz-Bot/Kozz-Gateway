import { Socket } from 'socket.io';

import * as introductionHandlers from '../Lifecycle/Introduction';
import * as messageHandlers from './messageHandler';
import * as proxyHandlers from './proxyHanlder';
import * as askingResourceHandlers from './askResource';
import * as chatEvents from './chatEvents';
import * as eventForwarding from './forwardEvent';
import * as panelModuleCommand from './panelModuleCommand';
import * as panelProxySubscription from './panelProxySubscription';

export const registerSocketEventHandlers = (socket: Socket, withPanel = true) => {
	Object.entries({
		...messageHandlers,
		...proxyHandlers,
		...introductionHandlers,
		...askingResourceHandlers,
		...chatEvents,
		...eventForwarding,
		...(withPanel ? { ...panelModuleCommand, ...panelProxySubscription } : {}),
	}).forEach(([evName, handler]) => {
		socket.on(evName, handler(socket));
	});
};
