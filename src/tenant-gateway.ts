import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { registerSocketEventHandlers } from './Events/Handling';

const port = Number(process.env.KOZZ_CONNECT_PORT || 4523);
const server = createServer();
const io = new Server(server, { maxHttpBufferSize: 256_000_000 });

io.on('connection', socket => registerSocketEventHandlers(socket, false));
server.listen(port, '127.0.0.1', () => {
	console.log(`Kozz Connect Gateway ouvindo em 127.0.0.1:${(server.address() as AddressInfo).port}`);
});
