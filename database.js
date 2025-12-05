process.stdout.setEncoding('utf8');

// Подключаем модуль sqlite3
const sqlite3 = require('sqlite3').verbose();

class Database {
    constructor() {
        this.db = null;
        this.readyPromise = new Promise((resolve, reject) => {
            this.db = new sqlite3.Database('./tasks.db', (err) => {
                if (err) {
                    console.error('Ошибка подключения к БД:', err.message);
                    reject(err);
                } else {
                    console.log('✅ Успешно подключились к SQLite базе данных');
                    this.createTables()
                        .then(() => resolve())
                        .catch(reject);
                }
            });
        });
    }

    async waitForReady() {
        await this.readyPromise;
    }

    createTables() {
        return new Promise((resolve, reject) => {
            // Включаем поддержку внешних ключей
            this.db.run('PRAGMA foreign_keys = ON;', (err) => {
                if (err) {
                    console.error('Не удалось включить внешние ключи:', err.message);
                    // Продолжаем, даже если не удалось — SQLite будет работать без FK
                }

                // 1. Создаём таблицу категорий
                const createCategories = `
                    CREATE TABLE IF NOT EXISTS categories (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        name TEXT NOT NULL UNIQUE,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )
                `;

                // 2. Создаём таблицу задач (с учётом категории)
                const createTasks = `
                    CREATE TABLE IF NOT EXISTS tasks (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        title TEXT NOT NULL,
                        description TEXT,
                        status TEXT DEFAULT 'pending',
                        category_id INTEGER,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
                    )
                `;

                // Выполняем последовательно
                this.db.serialize(() => {
                    this.db.run(createCategories, (err) => {
                        if (err) {
                            console.error('Ошибка создания таблицы категорий:', err.message);
                            return reject(err);
                        }

                        // Проверим, существует ли столбец category_id (на случай обновления старой БД)
                        this.db.all("PRAGMA table_info(tasks)", (err, info) => {
                            if (err) return reject(err);

                            const hasCategoryColumn = info.some(col => col.name === 'category_id');

                            if (!hasCategoryColumn) {
                                // Добавляем столбец, если его нет
                                this.db.run("ALTER TABLE tasks ADD COLUMN category_id INTEGER", (err) => {
                                    if (err) {
                                        console.error('Ошибка добавления category_id:', err.message);
                                        // Игнорируем, если столбец уже есть
                                    }
                                });
                            }

                            // Теперь создаём таблицу задач (или убеждаемся, что она существует)
                            const finalizeTableCreation = () => {
                                this.db.run(createTasks, (err) => {
                                    if (err) {
                                        console.error('Ошибка создания таблицы задач:', err.message);
                                        reject(err);
                                    } else {
                                        console.log('✅ Таблицы задач и категорий готовы');
                                        resolve();
                                    }
                                });
                            };
                        });
                    });
                });
            });
        });
    }

    // Синхронное создание таблицы
    createTableSync() {
        return new Promise((resolve, reject) => {
            const sql = `
 CREATE TABLE IF NOT EXISTS tasks (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 title TEXT NOT NULL,
description TEXT,
status TEXT DEFAULT 'pending',
 created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)
`;

            this.db.run(sql, (err) => {
                if (err) {
                    console.error('Ошибка создания таблицы:', err.message);
                    reject(err);
                } else {
                    console.log('✅ Таблица задач готова к использованию');
                    resolve();
                }
            });
        });
    }

    // Добавляем новую задачу
    addTask(title, description, callback) {
        const sql = `INSERT INTO tasks (title, description) VALUES (?, ?)`;
        this.db.run(sql, [title, description], function (err) {
            callback(err, this.lastID);
        });
    }

    // Добавляем новую задачу (Promise версия)
    addTaskSync(title, description) {
        return new Promise((resolve, reject) => {
            const sql = `INSERT INTO tasks (title, description) VALUES (?, ?)`;
            this.db.run(sql, [title, description], function (err) {
                if (err) {
                    reject(err);
                } else {
                    resolve(this.lastID);
                }
            });
        });
    }

    // Получаем все задачи
    getAllTasks(callback) {
        const sql = `SELECT * FROM tasks ORDER BY created_at DESC`;
        this.db.all(sql, [], (err, rows) => {
            callback(err, rows);
        });
    }

    // Получаем все задачи (Promise версия)
    getAllTasksSync() {
        return new Promise((resolve, reject) => {
            const sql = `SELECT * FROM tasks ORDER BY created_at DESC`;
            this.db.all(sql, [], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // Обновляем статус задачи
    updateTaskStatus(taskId, newStatus, callback) {
        const sql = `UPDATE tasks SET status = ? WHERE id = ?`;
        this.db.run(sql, [newStatus, taskId], function (err) {
            callback(err, this.changes);
        });
    }

    // Удаляем задачу
    deleteTask(taskId, callback) {
        const sql = `DELETE FROM tasks WHERE id = ?`;
        this.db.run(sql, [taskId], function (err) {
            callback(err, this.changes);
        });
    }

    // Закрываем соединение с БД
    close() {
        this.db.close((err) => {
            if (err) {
                console.error('Ошибка закрытия БД:', err.message);
            } else {
                console.log('🔌 Соединение с БД закрыто');
            }
        });
    }

    // Поиск задач по названию (с поддержкой частичного совпадения)
    searchTasksByTitle(searchTerm, callback) {
        const sql = `SELECT * FROM tasks WHERE title LIKE ? ORDER BY created_at DESC`;
        const pattern = `%${searchTerm}%`;
        this.db.all(sql, [pattern], (err, rows) => {
            callback(err, rows);
        });
    }

    // Promise-версия поиска
    searchTasksByTitleSync(searchTerm) {
        return new Promise((resolve, reject) => {
            const sql = `SELECT * FROM tasks WHERE title LIKE ? ORDER BY created_at DESC`;
            const pattern = `%${searchTerm}%`;
            this.db.all(sql, [pattern], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // Получить все категории
getAllCategoriesSync() {
    return new Promise((resolve, reject) => {
        const sql = `SELECT * FROM categories ORDER BY name`;
        this.db.all(sql, [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

// Добавить новую категорию
addCategorySync(name) {
    return new Promise((resolve, reject) => {
        const sql = `INSERT OR IGNORE INTO categories (name) VALUES (?)`;
        this.db.run(sql, [name.trim()], function(err) {
            if (err) {
                reject(err);
            } else {
                // Если категория уже существовала (из-за UNIQUE), получим её id
                const selectSql = `SELECT id FROM categories WHERE name = ?`;
                this.db.get(selectSql, [name.trim()], (err, row) => {
                    if (err) reject(err);
                    else resolve(row ? row.id : this.lastID);
                });
            }
        });
    });
}

// Получить задачи с именами категорий
getAllTasksWithCategoriesSync() {
    return new Promise((resolve, reject) => {
        const sql = `
            SELECT 
                t.id, t.title, t.description, t.status, t.created_at,
                c.name AS category_name
            FROM tasks t
            LEFT JOIN categories c ON t.category_id = c.id
            ORDER BY t.created_at DESC
        `;
        this.db.all(sql, [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

// Поиск задач с категориями по названию
searchTasksByTitleWithCategoriesSync(searchTerm) {
    return new Promise((resolve, reject) => {
        const sql = `
            SELECT 
                t.id, t.title, t.description, t.status, t.created_at,
                c.name AS category_name
            FROM tasks t
            LEFT JOIN categories c ON t.category_id = c.id
            WHERE t.title LIKE ?
            ORDER BY t.created_at DESC
        `;
        const pattern = `%${searchTerm}%`;
        this.db.all(sql, [pattern], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

// Добавить задачу с категорией
addTaskWithCategorySync(title, description, categoryName) {
    return new Promise(async (resolve, reject) => {
        try {
            let categoryId = null;
            if (categoryName && categoryName.trim()) {
                categoryId = await this.addCategorySync(categoryName.trim());
            }

            const sql = `INSERT INTO tasks (title, description, category_id) VALUES (?, ?, ?)`;
            this.db.run(sql, [title, description, categoryId], function(err) {
                if (err) reject(err);
                else resolve(this.lastID);
            });
        } catch (err) {
            reject(err);
        }
    });
}

}

module.exports = Database;