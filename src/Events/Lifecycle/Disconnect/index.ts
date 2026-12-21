import { Socket } from 'socket.io';
import { removeBoundary } from 'src/Boundaries';
import { removeHandler } from 'src/Handlers';
import { removePanelSessions } from 'src/PanelSessions';
import { removePanelProxySubscriptions } from 'src/PanelProxySubscriptions';
import {
	markBoundaryProxyOffline,
	markSubscriberProxyOffline,
} from 'src/Proxies';
import { getEntityBySocketId } from 'src/Entities';

export const addDisconnectHandlers = (socket: Socket) => {
	socket.on('disconnecting', () => {
		removePanelSessions(socket);
		removePanelProxySubscriptions(socket);
		// A reconnect can replace the registered socket before this one closes.
		const entity = getEntityBySocketId(socket.id);
		if (!entity) return;
		if (entity.role === 'Boundary') {
			markBoundaryProxyOffline(entity.name, entity.namespace);
			removeBoundary(socket.id);
		} else {
			markSubscriberProxyOffline(entity.name, entity.namespace);
			removeHandler(socket.id);
		}
	});
};
