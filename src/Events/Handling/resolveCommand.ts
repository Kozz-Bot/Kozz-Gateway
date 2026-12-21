import { getCommandAlias, getCommandAliasTargetModule } from 'src/Handlers';
import { parse } from 'src/Parser';

const appendImmediateArg = (
	targetImmediateArg: string | null | undefined,
	incomingQuery: string
) => {
	const immediateArg = [targetImmediateArg || '', incomingQuery]
		.map(value => value.trim())
		.filter(Boolean)
		.join(' ');

	return immediateArg || null;
};

const mergeNamedArgs = (
	targetNamedArgs: Record<string, string | number | boolean> | undefined,
	incomingNamedArgs: Record<string, string | number | boolean> | null
) => {
	const namedArgs = {
		...(targetNamedArgs || {}),
		...(incomingNamedArgs || {}),
	};

	return Object.keys(namedArgs).length ? namedArgs : null;
};

const getQuery = (method: string, immediateArg: string | null) => {
	return method !== 'default'
		? `${method} ${immediateArg || ''}`.trim()
		: immediateArg ?? '';
};

export const resolveCommand = (body: string, namespace: string) => {
	const command = parse(body);
	if (command.isError) return null;
	const { module, method, immediateArg, namedArgs, query } = command.result;
	const alias = getCommandAlias(module, namespace);
	const target = alias?.alias.target;
	const targetModule = alias ? getCommandAliasTargetModule(alias) : module;
	const targetMethod = target?.method || method;
	const targetImmediateArg = target
		? appendImmediateArg(target.immediateArg, query)
		: immediateArg;
	const targetNamedArgs = target
		? mergeNamedArgs(target.namedArgs, namedArgs)
		: namedArgs;
	return {
		module: targetModule,
		method: targetMethod,
		immediateArg: targetImmediateArg,
		namedArgs: targetNamedArgs,
		query: getQuery(targetMethod, targetImmediateArg),
	};
};
