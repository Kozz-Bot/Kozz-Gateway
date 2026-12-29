import type { Socket } from 'socket.io';
import { getBoundaryByName } from './Boundaries';
import {
	addListenerToHandler,
	getHandlerByName,
	removeListenerFromHandler,
} from './Handlers';
import { revokeProxy } from './Proxies';
import * as messages from './Events/Handling/messageHandler';
import { ask_resource, reply_resource } from './Events/Handling/askResource';
import { forward_event } from './Events/Handling/forwardEvent';
import { request_proxy, revoke_proxy } from './Events/Handling/proxyHanlder';

const actions = {
	send_message: messages.send_message,
	delete_message: messages.delete_message,
	reply_with_text: messages.reply_with_text,
	reply_with_media: messages.reply_with_media,
	reply_with_sticker: messages.reply_with_sticker,
	react_message: messages.react_message,
	edit_message: messages.edit_message,
};

// The module controls its WhatsApp, never service identities or the owner panel.
export function bindAutomation(
	socket: Socket,
	name: string,
	namespace: string,
	boundary: string
) {
	const ownBoundary = (id: unknown) =>
		typeof id === 'string' &&
		(id === 'kozz-zapo' ||
			id === boundary ||
			id === getBoundaryByName(boundary, namespace)?.id);
	const peer = (id: unknown) =>
		typeof id === 'string' && getHandlerByName(id, namespace)?.socket.data.grant;
	for (const [event, factory] of Object.entries(actions)) {
		const send = factory(socket);
		socket.on(event, p => {
			if (
				!ownBoundary(p?.boundaryId || p?.boundaryName) ||
				p.media?.transportType === 'url'
			)
				return;
			send({
				...p,
				boundaryId: boundary,
				boundaryName: boundary,
				namespace,
				author: name,
			});
		});
	}
	socket.on('ask_resource', p => {
		const { request, responder } = p ?? {};
		if (
			typeof request?.id !== 'string' ||
			typeof request.resource !== 'string' ||
			!responder ||
			request.resource.startsWith('owner_ai_')
		)
			return;
		const { type, id } = responder;
		if (
			!(type === 'Boundary' && ownBoundary(id)) &&
			!(type === 'Handler' && peer(id)) &&
			type !== 'Gateway'
		)
			return;
		ask_resource(socket)({
			...p,
			requester: { type: 'Handler', id: socket.id, namespace },
			responder: { type, id: type === 'Boundary' ? boundary : id, namespace },
		});
	});
	socket.on('reply_resource', p => {
		if (p?.requester?.type !== 'Handler' || typeof p.request?.id !== 'string')
			return;
		const target = p.requester.id;
		if (
			typeof target !== 'string' ||
			!socket.nsp.sockets.get(target)?.data.grant ||
			socket.nsp.sockets.get(target)?.data.grant.namespace !== namespace
		)
			return;
		reply_resource(socket)({
			...p,
			requester: { type: 'Handler', id: target, namespace },
		});
	});
	for (const [event, handle] of [
		['request_proxy', request_proxy(socket)],
		['revoke_proxy', revoke_proxy(socket)],
	] as const) {
		socket.on(event, p => {
			const chats = p?.source?.chats;
			if (
				!ownBoundary(p?.source?.boundary) ||
				(chats !== '*' &&
					(!Array.isArray(chats) || !chats.every(c => typeof c === 'string')))
			)
				return;
			handle({ subscriber: name, source: { boundary, chats } });
		});
	}
	socket.once('disconnect', () =>
		revokeProxy({ subscriber: name, source: { boundary } }, namespace)
	);
	socket.on('event_forward_request', p => {
		if (typeof p?.eventName !== 'string' || typeof p.sourceId !== 'string') return;
		const source = ownBoundary(p.sourceId) ? boundary : p.sourceId;
		if (source === boundary || source.startsWith('ext-'))
			addListenerToHandler(name, p.eventName, source, namespace);
	});
	socket.on('event_forward_revoke', p => {
		if (typeof p?.eventName === 'string')
			removeListenerFromHandler(socket.id, p.eventName);
	});
	socket.on('forward_event', p => {
		if (typeof p?.eventName === 'string') forward_event(socket)(p);
	});
}
