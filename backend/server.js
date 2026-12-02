require('dotenv').config();
const app = require('./app');
const connectDB = require('./common/config/db'); // Aapke folder structure ke mutabik
const { resumeProcessing } = require('./modules/Faculty/ProcessingCenter/ProcessingCenterController');

const PORT = process.env.PORT || 5000;

// Validate required environment variables at startup
const requiredEnvVars = ['MONGO_URI', 'JWT_SECRET'];
const missingVars = requiredEnvVars.filter(v => !process.env[v]);
if (missingVars.length > 0) {
    console.error(`❌ Missing required environment variables: ${missingVars.join(', ')}`);
    console.error('Please check your .env file and ensure all required variables are set.');
    process.exit(1);
}

const startServer = async () => {
    try {
        // Database Connection
        await connectDB();
        await resumeProcessing();
        require("./common/utils/notificationDelivery").startDelivery();
        console.log("✅ Database connected successfully");

        const stopBackups = require('./modules/Admin/SystemManagement/SystemManagementController').startBackupSchedule();

        // Server Initialization
        const server = app.listen(PORT, () => {
            console.log(`🚀 Server running on port ${PORT}`);
        });

        // Graceful Shutdown handling
        const gracefulShutdown = (signal) => {
            console.log(`\n⚠️ Received ${signal}. Shutting down gracefully...`);
            server.close(async () => {
                await stopBackups();
                console.log("✅ Server closed.");
                process.exit(0);
            });
        };

        process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
        process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    } catch (err) {
        console.error("❌ Failed to start server:", err.message);
        process.exit(1);
    }
};

startServer();
