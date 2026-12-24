import childProcess from 'child_process';
import test from 'ava';
import isWsl from 'is-wsl';
import open from '.';

let chromeName;
let firefoxName;
let chromeWslName;
let firefoxWslName;

if (process.platform === 'darwin') {
	chromeName = 'google chrome canary';
	firefoxName = 'firefox';
} else if (process.platform === 'win32' || isWsl) {
	chromeName = 'Chrome';
	firefoxName = 'C:\\Program Files\\Mozilla Firefox\\firefox.exe';
	chromeWslName = '/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe';
	firefoxWslName = '/mnt/c/Program Files/Mozilla Firefox/firefox.exe';
} else if (process.platform === 'linux') {
	chromeName = 'google-chrome';
	firefoxName = 'firefox';
}

// Tests only checks that opening doesn't return an error
// it has no way make sure that it actually opened anything.

// These have to be manually verified.

// Run `open` as if it was running on Windows and return the decoded `-EncodedCommand` script it would hand to PowerShell, so the command can be inspected on any platform.
const getPowerShellCommand = async (target, options) => {
	const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
	const originalSpawn = childProcess.spawn;
	let spawnArguments;

	Object.defineProperty(process, 'platform', {value: 'win32'});
	childProcess.spawn = (command, cliArguments) => {
		spawnArguments = cliArguments;
		return {unref() {}};
	};

	try {
		await open(target, options);
	} finally {
		Object.defineProperty(process, 'platform', platformDescriptor);
		childProcess.spawn = originalSpawn;
	}

	return Buffer.from(spawnArguments[spawnArguments.length - 1], 'base64').toString('utf16le');
};

test('open file in default app', async () => {
	await open('index.js');
});

test('wait for the app to close if wait: true', async () => {
	await open('https://sindresorhus.com', {wait: true});
});

test('encode URL if url: true', async () => {
	await open('https://sindresorhus.com', {url: true});
});

test('open URL in default app', async () => {
	await open('https://sindresorhus.com');
});

test('open URL in specified app', async () => {
	await open('https://sindresorhus.com', {app: firefoxName});
});

test('open URL in specified app with arguments', async () => {
	await open('https://sindresorhus.com', {app: [chromeName, '--incognito']});
});

test('return the child process when called', async t => {
	const cp = await open('index.js');
	t.true('stdout' in cp);
});

test('open URL with query strings', async () => {
	await open('https://sindresorhus.com/?abc=123&def=456');
});

test('open URL with a fragment', async () => {
	await open('https://sindresorhus.com#projects');
});

test('open URL with query strings and spaces', async () => {
	await open('https://sindresorhus.com/?abc=123&def=456&ghi=with spaces');
});

test('open URL with query strings and a fragment', async () => {
	await open('https://sindresorhus.com/?abc=123&def=456#projects');
});

test('open URL with query strings and pipes', async () => {
	await open('https://sindresorhus.com/?abc=123&def=456&ghi=w|i|t|h');
});

test('open URL with query strings, spaces, pipes and a fragment', async () => {
	await open('https://sindresorhus.com/?abc=123&def=456&ghi=w|i|t|h spaces#projects');
});

test('open URL with query strings and URL reserved characters', async () => {
	await open('https://httpbin.org/get?amp=%26&colon=%3A&comma=%2C&commat=%40&dollar=%24&equals=%3D&plus=%2B&quest=%3F&semi=%3B&sol=%2F');
});

test('open URL with query strings and URL reserved characters with `url` option', async () => {
	await open('https://httpbin.org/get?amp=%26&colon=%3A&comma=%2C&commat=%40&dollar=%24&equals=%3D&plus=%2B&quest=%3F&semi=%3B&sol=%2F', {url: true});
});

test('open URL with single backtick', async () => {
	await open('https://httpbin.org/get?test=backtick ` here');
});

test('open URL with double backticks', async () => {
	await open('https://httpbin.org/get?test=backticks `` here');
});

test.serial('open URL with PowerShell subexpression is not executed on Windows', async t => {
	const command = await getPowerShellCommand('https://example.com/?q=$(Start-Process calc)');
	t.is(command, 'Start \'https://example.com/?q=$(Start-Process calc)\'');
});

test.serial('open URL with single quotes cannot break out of the PowerShell string on Windows', async t => {
	const command = await getPowerShellCommand('https://example.com/?q=\'; Start-Process calc; \'');
	t.is(command, 'Start \'https://example.com/?q=\'\'; Start-Process calc; \'\'\'');
});

test.serial('open URL with typographic single quotes cannot break out of the PowerShell string on Windows', async t => {
	// PowerShell also treats these as string delimiters, so they must be doubled too.
	for (const quote of ['\u2018', '\u2019', '\u201A', '\u201B']) {
		// eslint-disable-next-line no-await-in-loop
		const command = await getPowerShellCommand(`https://example.com/?q=${quote}; Start-Process calc; #`);
		t.is(command, `Start 'https://example.com/?q=${quote}${quote}; Start-Process calc; #'`);
	}

	// Double quotes are not delimiters inside a single-quoted string.
	const command = await getPowerShellCommand('https://example.com/?q=a\u201Cb\u201Dc\u201Ed"e');
	t.is(command, 'Start \'https://example.com/?q=a\u201Cb\u201Dc\u201Ed"e\'');
});

test.serial('open URL with backticks and double quotes is passed literally to PowerShell on Windows', async t => {
	const command = await getPowerShellCommand('https://example.com/?q=`"; Start-Process calc; #');
	t.is(command, 'Start \'https://example.com/?q=`"; Start-Process calc; #\'');
});

test.serial('open URL in specified app escapes the app name and arguments for PowerShell on Windows', async t => {
	const appName = 'C:\\Program Files\\$(Start-Process calc)\\app.exe';

	const command = await getPowerShellCommand('https://example.com/?q=$(Start-Process calc)', {app: [appName, '--flag=$(Start-Process calc)', 'it\'s']});
	t.is(command, `Start '${appName}' -ArgumentList 'https://example.com/?q=$(Start-Process calc)','--flag=$(Start-Process calc)','it''s'`);

	const appCommand = await getPowerShellCommand('\'; Start-Process calc; \'', {app: 'C:\\it\'s\u2019\\app.exe'});
	t.is(appCommand, 'Start \'C:\\it\'\'s\u2019\u2019\\app.exe\' -ArgumentList \'\'\'; Start-Process calc; \'\'\'');
});

if (isWsl) {
	test('open URL in specified Windows app given a WSL path to the app', async () => {
		await open('https://sindresorhus.com', {app: firefoxWslName});
	});

	test('open URL in specified Windows app with arguments given a WSL path to the app', async () => {
		await open('https://sindresorhus.com', {app: [chromeWslName, '--incognito']});
	});

	test('open URL with query strings and spaces works with `url` option', async () => {
		await open('https://sindresorhus.com/?abc=123&def=456&ghi=with spaces', {url: true});
	});

	test('open URL with query strings works with `url` option', async () => {
		await open('https://sindresorhus.com/?abc=123&def=456', {url: true});
	});
}
