process.stdout.setEncoding('utf8');

const Database = require('./database.js');
const readline = require('readline-sync');
class TodoApp {
    constructor() {
        this.db = new Database();
        this.isRunning = true;
        this.isReady = false;
    }

    // Главное меню приложения
    showMenu() {
        console.log('\n📋 МЕНЕДЖЕР ЗАДАЧ');
        console.log('1. 📝 Добавить задачу');
        console.log('2. 👀 Показать все задачи');
        console.log('3. 🔍 Найти задачу по названию');
        console.log('4. ✅ Отметить задачу выполненной');
        console.log('5. 🗑️ Удалить задачу');
        console.log('6. 🚪 Выйти'); 
    }

    // Запуск приложения
    async start() {
        console.log('🎉 Добро пожаловать в менеджер задач!');
        console.log('⏳ Инициализация базы данных...');

        // Ждем готовности базы данных
        try {
            await this.db.waitForReady(); // теперь это дождётся и подключения, и создания таблицы
            this.isReady = true;
            console.log('✅ Приложение готово к работе!');
        } catch (err) {
            console.error('❌ Не удалось инициализировать БД:', err.message);
            process.exit(1);
        }

        while (this.isRunning) {
            this.showMenu();
            const choice = readline.question('Выберите действие (1-6): ');

            switch (choice) {
                case '1':
                    await this.addTask();
                    break;
                case '2':
                    await this.showAllTasks();
                    break;
                case '3':
                    await this.searchTasks(); 
                    break;
                case '4':
                    await this.updateTaskStatus();
                    break;
                case '5':
                    await this.deleteTask();
                    break;
                case '6':
                    this.exit();
                    break;
                default:
                    console.log('❌ Неверный выбор. Попробуйте снова.');
            }
        }
    }

    // Метод для поиска задач по названию
    async searchTasks() {
        console.log('\n🔍 ПОИСК ЗАДАЧ ПО НАЗВАНИЮ');
        const searchTerm = readline.question('Введите название задачи для поиска: ');
    
        if (!searchTerm.trim()) {
            console.log('❌ Пустой поисковый запрос.');
            return;
        }
    
        try {
            const tasks = await this.db.searchTasksByTitleSync(searchTerm.trim());
    
            if (tasks.length === 0) {
                console.log('📭 Задачи по вашему запросу не найдены.');
                return;
            }
    
            console.log(`\n📄 Найдено задач: ${tasks.length}`);
            tasks.forEach(task => {
                const statusIcon = task.status === 'completed' ? '✅' : '⏳';
                console.log(`${statusIcon} [${task.id}] ${task.title}`);
                console.log(`   📝 ${task.description}`);
                console.log(`   📅 Создана: ${task.created_at}`);
                if (task.category_name) {
                    console.log(`   📁 Категория: ${task.category_name}`);
                }
                console.log('---');
            });
        } catch (err) {
            console.log('❌ Ошибка при поиске задач:', err.message);
        }
    }

    // Метод для добавления задачи
    async addTask() {
        console.log('\n➕ ДОБАВЛЕНИЕ НОВОЙ ЗАДАЧИ');
        const title = readline.question('Введите название задачи: ');
        const description = readline.question('Введите описание задачи: ');
        
        // Получаем список категорий
        const categories = await this.db.getAllCategoriesSync();
        let categoryName = '';
        
        if (categories.length > 0) {
            console.log('\n📂 Доступные категории:');
            categories.forEach(cat => {
                console.log(`  ${cat.id}. ${cat.name}`);
            });
            console.log('  0. Создать новую категорию');
            const choice = readline.question('Выберите категорию (или введите название новой): ');
            
            if (choice === '0') {
                categoryName = readline.question('Введите название новой категории: ');
            } else {
                const selected = categories.find(cat => cat.id == choice);
                categoryName = selected ? selected.name : choice; // если ввели имя вручную
            }
        } else {
            const createNew = readline.question('Нет категорий. Создать категорию? (д/н): ');
            if (createNew.toLowerCase().startsWith('д')) {
                categoryName = readline.question('Введите название категории: ');
            }
        }
    
        try {
            const taskId = await this.db.addTaskWithCategorySync(title, description, categoryName);
            console.log(`✅ Задача успешно добавлена с ID: ${taskId}`);
            if (categoryName) console.log(`📁 Категория: ${categoryName}`);
        } catch (err) {
            console.log('❌ Ошибка при добавлении задачи:', err.message);
        }
    }

    // Метод для показа всех задач
    async showAllTasks() {
        console.log('\n📄 ВСЕ ЗАДАЧИ:');
        
        if (!this.isReady) {
            console.log('❌ База данных еще не готова. Попробуйте позже.');
            return;
        }
        
        try {
            const tasks = await this.db.getAllTasksWithCategoriesSync();
            
            if (tasks.length === 0) {
                console.log('📭 Список задач пуст');
                return;
            }
            
            tasks.forEach(task => {
                const statusIcon = task.status === 'completed' ? '✅' : '⏳';
                console.log(`${statusIcon} [${task.id}] ${task.title}`);
                console.log(`   📝 ${task.description}`);
                if (task.category_name) {
                    console.log(`   📁 Категория: ${task.category_name}`);
                }
                console.log(`   📅 Создана: ${task.created_at}`);
                console.log('---');
            });
        } catch (err) {
            console.log('❌ Ошибка при получении задач:', err.message);
        }
    }

    // Метод для обновления статуса задачи
    async updateTaskStatus() {
        const tasks = await this.db.getAllTasksWithCategoriesSync();
        if (tasks.length === 0) {
            console.log('\n📭 Нет задач для обновления.');
            return;
        }
    
        console.log('\n📄 Текущие задачи:');
        tasks.forEach(task => {
            const statusIcon = task.status === 'completed' ? '✅' : '⏳';
            console.log(`${statusIcon} [${task.id}] ${task.title}`);
        });
    
        const taskId = readline.question('\nВведите ID задачи для отметки выполненной: ');
        if (!taskId) {
            console.log('❌ ID не указан.');
            return;
        }
    
        try {
            const changes = await this.db.updateTaskStatus(taskId, 'completed');
            if (changes === 0) {
                console.log('❌ Задача с таким ID не найдена');
            } else {
                console.log('✅ Задача отмечена как выполненная');
            }
        } catch (err) {
            console.log('❌ Ошибка при обновлении задачи:', err.message);
        }
    }

    // Метод для удаления задачи
    async deleteTask() {
        const tasks = await this.db.getAllTasksWithCategoriesSync();
        if (tasks.length === 0) {
            console.log('\n📭 Нет задач для удаления.');
            return;
        }
    
        console.log('\n📄 Текущие задачи:');
        tasks.forEach(task => {
            console.log(`[${task.id}] ${task.title}`);
        });
    
        const taskId = readline.question('\nВведите ID задачи для удаления: ');
        if (!taskId) {
            console.log('❌ ID не указан.');
            return;
        }
    
        try {
            const changes = await this.db.deleteTask(taskId);
            if (changes === 0) {
                console.log('❌ Задача с таким ID не найдена');
            } else {
                console.log('✅ Задача успешно удалена');
            }
        } catch (err) {
            console.log('❌ Ошибка при удалении задачи:', err.message);
        }
    }

    // Метод для выхода из приложения
    exit() {
        console.log('👋 До свидания!');
        this.isRunning = false;
        this.db.close();
    }
}

// Запускаем приложение
const app = new TodoApp();
app.start().catch(err => {
    console.error('❌ Ошибка запуска приложения:', err.message);
    process.exit(1);
});