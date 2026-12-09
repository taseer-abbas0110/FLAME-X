
require('dotenv').config();

const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const readline = require('readline');

const dbConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: Number(process.env.DB_PORT) || 3306
};

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(question) {
    return new Promise(resolve => {
        rl.question(question, answer => {
            resolve(answer.trim());
        });
    });
}

function askPassword(question) {
    return new Promise((resolve, reject) => {
        const stdin = process.stdin;

        if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
            reject(new Error(
                'Password input requires a terminal. Use the VS Code integrated terminal.'
            ));
            return;
        }

        let password = '';

        process.stdout.write(question);
        stdin.setRawMode(true);
        stdin.resume();

        function onData(data) {
            for (const char of data.toString()) {
                if (char === '\u0003') {
                    stdin.setRawMode(false);
                    stdin.removeListener('data', onData);
                    process.stdout.write('\n');
                    process.exit(1);
                }

                if (char === '\r' || char === '\n') {
                    stdin.setRawMode(false);
                    stdin.removeListener('data', onData);
                    process.stdout.write('\n');
                    resolve(password);
                    return;
                }

                if (char === '\u007f' || char === '\b') {
                    password = password.slice(0, -1);
                    continue;
                }

                if (char >= ' ') {
                    password += char;
                }
            }
        }

        stdin.on('data', onData);
    });
}

async function createAdmin() {
    let connection;

    try {
        const username = await ask('Admin username: ');
        const email = await ask('Admin email: ');

        // Close readline before switching to hidden password input.
        rl.close();

        const password = await askPassword('Admin password: ');
        const confirmPassword = await askPassword('Confirm password: ');

        if (!/^[a-zA-Z0-9_]{3,50}$/.test(username)) {
            throw new Error(
                'Username must be 3-50 characters and contain only letters, numbers, and underscores.'
            );
        }

        if (
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            email.length > 255
        ) {
            throw new Error('Please enter a valid email address.');
        }

        if (password.length < 12 || password.length > 72) {
            throw new Error(
                'Password must contain between 12 and 72 characters.'
            );
        }

        if (password !== confirmPassword) {
            throw new Error('Passwords do not match.');
        }

        const passwordHash = await bcrypt.hash(password, 12);

        connection = await mysql.createConnection(dbConfig);

        await connection.execute(
            `INSERT INTO admins (
                username,
                email,
                password_hash
            ) VALUES (?, ?, ?)`,
            [
                username,
                email.toLowerCase(),
                passwordHash
            ]
        );

        console.log('\nAdmin account created successfully!');

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            console.error(
                '\nThat username or email is already registered.'
            );
        } else {
            console.error('\nError:', error.message);
        }

        process.exitCode = 1;

    } finally {
        if (connection) {
            await connection.end();
        }

        rl.close();
    }
}

createAdmin();
