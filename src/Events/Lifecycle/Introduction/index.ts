import { Introduction } from 'kozz-types/dist';
import { Socket } from 'socket.io';
import { addBoundary } from 'src/Boundaries';
import { addHandler } from 'src/Handlers';
import { addDisconnectHandlers } from '../Disconnect';
import { markBoundaryProxyOnline, markSubscriberProxyOnline } from 'src/Proxies';
import { normalizeNamespace } from 'src/Entities';

export const introduction = (socket: Socket) => (input: Introduction) => {
	if (input.role === 'Dashboard') return;
	const { name, role } = input;
	const namespace = normalizeNamespace(input.namespace);
	addDisconnectHandlers(socket);
	if (role === 'boundary') {
		addBoundary(socket, {
			name,
			role,
			namespace,
			platform: input.platform,
			OS: input.OS,
		});
		markBoundaryProxyOnline(name, namespace);
	} else {
		addHandler(socket, {
			name,
			role,
			namespace,
			methods: input.methods,
			aliases: input.aliases,
		});
		markSubscriberProxyOnline(name, namespace);
	}
	socket.emit('introduction_ack', { success: true });
};
