const Course = require("./CoursesModel");
const CatalogCourse = require("../../Admin/CourseManagement/CourseManagementModel");
const User = require("../../Auth/userModel");
const { studentCourses } = require("./courseProgress");
const Lecture = require("../LectureLibrary/LectureLibraryModel");
const aiClient = require("../../../common/utils/aiClient");

// Create Course
exports.createCourse = async (req,res)=>{

    try{

        const { studentId, courseCode } = req.body;
        if (typeof studentId !== "string" || !/^[a-f0-9]{24}$/i.test(studentId)
            || typeof courseCode !== "string" || !courseCode.trim()) {
            return res.status(400).json({ success: false, message: "Enter a student ID and course code." });
        }
        const [student, catalog] = await Promise.all([
            User.exists({ _id: studentId, role: "student", status: { $ne: "Inactive" } }),
            CatalogCourse.findOne({ code: courseCode.trim() })
        ]);
        if (!student || !catalog) {
            return res.status(404).json({ success: false, message: "Student or course not found." });
        }
        if (catalog.classKey) return res.status(409).json({ message: 'Assign this required course through the student’s class.' });
        const course = await Course.findOneAndUpdate({ studentId, courseCode: catalog.code }, {
            $setOnInsert: { courseName: catalog.name, instructor: catalog.instructor || "" }
        }, { new: true, upsert: true, runValidators: true });

        res.status(201).json({

            success:true,

            message:"Course created successfully.",

            data:course

        });

    }

    catch(err){

        res.status(500).json({

            success:false,

            message:err.message

        });

    }

};

// Get All Courses
exports.getCourses = async(req,res)=>{

    try{

        const courses = await studentCourses(req.user.id);
        res.json({ success: true, data: courses });

    }

    catch(err){

        res.status(500).json({

            success:false,

            message:err.message

        });

    }

};

// Get Course
exports.getCourse = async(req,res)=>{

    try{

        const course = await Course.findOne({

            _id:req.params.id,

            studentId:req.user.id

        });

        if(!course){

            return res.status(404).json({

                success:false,

                message:"Course not found."

            });

        }

        res.json({

            success:true,

            data:course

        });

    }

    catch(err){

        res.status(500).json({

            success:false,

            message:err.message

        });

    }

};

// Update Progress
exports.updateProgress = async(req,res)=>{

    try{

        const course = await Course.findOne({

            _id:req.params.id,

            studentId:req.user.id

        });

        if(!course){

            return res.status(404).json({

                success:false,

                message:"Course not found."

            });

        }

        course.progress = req.body.progress;

        await course.save();

        res.json({

            success:true,

            message:"Progress updated.",

            data:course

        });

    }

    catch(err){

        res.status(500).json({

            success:false,

            message:err.message

        });

    }

};

// Delete Course
exports.deleteCourse = async(req,res)=>{

    try{

        const removed = await Course.findOneAndDelete({
            classKey: null,

            _id:req.params.id,

            studentId:req.user.id

        });

        if (!removed) return res.status(409).json({ message: 'Required courses are managed by class placement.' });
        res.json({

            success:true,

            message:"Course deleted."

        });

    }

    catch(err){

        res.status(500).json({

            success:false,

            message:err.message

        });

    }

};

exports.generateSummary = async(req,res)=>{
    const course = await Course.findOne({ studentId: req.user.id, courseCode: req.body.courseCode });
    if (!course) return res.status(404).json({ message: "Course enrollment not found." });
    const published = await Lecture.find(require('../../../common/utils/lectureAccess').studentLectureScope([course]))
        .sort({ uploadDate: -1 }).limit(12).select("title").lean();
    const prompt = `Help a student plan their study for ${course.courseName} (${course.courseCode}). Give a short overview and three specific study suggestions. Use the supplied course information.\nDescription: ${(course.description || "").slice(0, 700)}\nPublished lecture titles: ${published.map(lecture => lecture.title).join(", ").slice(0, 1800) || "None yet"}.\nDo not invent the course schedule, assessments or syllabus.`;
    const { answer } = await aiClient.askQuestion(prompt);
    if (!answer?.trim()) return res.status(502).json({ message: "The tutor returned no summary. Try again." });
    res.json({ success: true, data: answer });
};
