const mongoose = require("mongoose");

const MessageSchema = new mongoose.Schema(
{
    role:{
        type:String,
        enum:["student","assistant"],
        required:true
    },

    message:{
        type:String,
        required:true,
        trim:true
    },

    timestamp:{
        type:Date,
        default:Date.now
    }

});

const AITutorSchema = new mongoose.Schema(
{
    studentId:{
        type:String,
        required:true
    },

    subject:{
        type:String,
        default:"General"
    },

    title:{
        type:String,
        default:"New Chat"
    },

    lectureId: mongoose.Schema.Types.ObjectId,
    messages:[MessageSchema]

},
{
    timestamps:true
});

AITutorSchema.index({ studentId: 1, lectureId: 1, updatedAt: -1 });
module.exports = mongoose.model(
    "StudentsAITutor",
    AITutorSchema
);
