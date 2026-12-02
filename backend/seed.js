const mongoose = require('mongoose');
require('dotenv').config();

// Import Models
const User = require('./modules/Auth/userModel');
const Course = require('./modules/Admin/CourseManagement/CourseManagementModel');
const ModerationItem = require('./modules/Admin/ContentModeration/ContentModerationModel');
const Assignment = require('./modules/Students/Assignments/AssignmentsModel');
const AIQuiz = require('./modules/Students/AIQuiz/AIQuizModel');
const AINotes = require('./modules/Students/AINotes/AINotesModel');
const LectureLibrary = require('./modules/Students/LectureLibrary/LectureLibraryModel');
const Notification = require('./modules/Students/Notifications/NotificationsModel');
const Profile = require('./modules/Students/Profile/ProfileModel');
const Progress = require('./modules/Students/Progress/ProgressModel');
const StudentCourse = require('./modules/Students/Courses/CoursesModel');
const FacultyAssignment = require('./modules/Faculty/Assignments/AssignmentsModel');
const FacultyStudent = require('./modules/Faculty/Students/StudentsModel');
const FacultySettings = require('./modules/Faculty/Settings/SettingsModel');
const FacultyConversation = require('./modules/Faculty/Messages/MessagesModel');

const seedDB = async () => {
  try {
    const mongoUri = process.env.DEMO_MONGO_URI || 'mongodb://localhost:27017/vidyastra_demo';
    const target = new URL(mongoUri);
    if (!process.argv.includes('--reset-demo-data') || process.env.NODE_ENV === 'production'
      || target.protocol !== 'mongodb:' || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)
      || target.pathname !== '/vidyastra_demo' || target.search || target.hash) {
      throw new Error('Use --reset-demo-data with a local MongoDB database named vidyastra_demo.');
    }
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB for seeding');

    // Clear existing data
    await User.deleteMany({});
    await Course.deleteMany({});
    await ModerationItem.deleteMany({});
    await Assignment.deleteMany({});
    await AIQuiz.deleteMany({});
    await AINotes.deleteMany({});
    await LectureLibrary.deleteMany({});
    await Notification.deleteMany({});
    await Profile.deleteMany({});
    await Progress.deleteMany({});
    await StudentCourse.deleteMany({});
    await FacultyAssignment.deleteMany({});
    await FacultyStudent.deleteMany({});
    await FacultySettings.deleteMany({});
    await FacultyConversation.deleteMany({});
    console.log('🧹 Cleaned existing database collections');

    // 1. Seed Users
    const studentUser = await User.create({
      name: "Vikash Kumar",
      email: "student@nitj.ac.in",
      username: "student",
      password: "student123",
      role: "student",
      department: "CSE",
      details: { rollNo: "20103001" },
      status: "Active"
    });

    const teacherUser = await User.create({
      name: "Dr. A. K. Sharma",
      email: "teacher@nitj.ac.in",
      username: "teacher",
      password: "teacher123",
      role: "teacher",
      department: "CSE",
      status: "Active"
    });

    await User.create({
      name: "System Admin",
      email: "admin@nitj.ac.in",
      username: "admin",
      password: "admin123",
      role: "admin",
      department: "Admin",
      status: "Active"
    });

    const secondStudent = await User.create({
      name: 'Anjali Sharma', email: 'anjali@nitj.ac.in', username: 'anjali', password: 'student123',
      role: 'student', department: 'CSE', details: { rollNo: '20103002' }
    });
    const networksTeacher = await User.create({
      name: 'Dr. Geeta Saini', email: 'networks@nitj.ac.in', username: 'networks', password: 'teacher123',
      role: 'teacher', department: 'CSE'
    });

    console.log('👤 Created users: Admin (admin/admin123), Teacher (teacher/teacher123), Student (student/student123)');

    // Seed Faculty Settings
    const teacherId = teacherUser._id.toString();
    await FacultySettings.create({
      facultyId: teacherId,
      name: "Dr. A. K. Sharma",
      department: "CSE",
      email: "teacher@nitj.ac.in",
      office: "Room 305, Block A",
      phone: "+91-9876543210",
      smsAlerts: true,
      autoGrader: true
    });
    console.log('📝 Created Faculty Settings');

    // Seed Faculty Students
    await FacultyStudent.create({
      rollNo: "20103001",
      name: "Vikash Kumar",
      email: "student@nitj.ac.in",
      course: "Data Structures & Algorithms",
      attendance: 92,
      progress: 75,
      status: "Active"
    });
    await FacultyStudent.create({
      rollNo: "20103002",
      name: "Anjali Sharma",
      email: "anjali@nitj.ac.in",
      course: "Operating Systems",
      attendance: 88,
      progress: 60,
      status: "Active"
    });
    console.log('🧑‍🎓 Seeded Faculty Students Roster');

    // Get student ID to associate with student data
    const studentId = studentUser._id.toString();

    // 2. Seed Student Profile
    await Profile.create({
      studentId: studentId,
      name: "Vikash Kumar",
      email: "student@nitj.ac.in",
      department: "Computer Science",
      semester: 6,
      cgpa: 8.75
    });
    console.log('📝 Created Student Profile');

    // 3. Seed Courses
    await Course.create({
      code: "CS-301",
      name: "Data Structures & Algorithms",
      semester: "6th",
      department: "CSE",
      instructor: "Dr. A. K. Sharma",
      instructorId: teacherId,
      enrollments: 0,
      schedule: "Mon/Wed 10:00 AM"
    });

    await Course.create({
      code: "CS-302",
      name: "Operating Systems",
      semester: "6th",
      department: "CSE",
      instructor: "Dr. A. K. Sharma",
      instructorId: teacherId,
      enrollments: 0,
      schedule: "Tue/Thu 11:30 AM"
    });

    await Course.create({
      code: "CS-303",
      name: "Computer Networks",
      semester: "6th",
      department: "CSE",
      instructor: "Dr. Geeta Saini",
      instructorId: networksTeacher._id,
      enrollments: 0,
      schedule: "Fri 2:00 PM"
    });

    console.log('📚 Seeded 3 CSE Courses');

    // 3b. Seed Student Courses (specific to this student)
    await StudentCourse.create({
      studentId: studentId,
      courseCode: "CS-301",
      courseName: "Data Structures & Algorithms",
      instructor: "Dr. A. K. Sharma",
      description: "Fundamental concepts of data structures and algorithms.",
      progress: 75,
      status: "Active"
    });

    await StudentCourse.create({
      studentId: studentId,
      courseCode: "CS-302",
      courseName: "Operating Systems",
      instructor: "Dr. A. K. Sharma",
      description: "Principles of operating systems including processes, memory, and devices.",
      progress: 60,
      status: "Active"
    });

    await StudentCourse.create({
      studentId: studentId,
      courseCode: "CS-303",
      courseName: "Computer Networks",
      instructor: "Dr. Geeta Saini",
      description: "Fundamentals of networking protocol layers, architecture, and network security.",
      progress: 40,
      status: "Active"
    });

    await StudentCourse.create({
      studentId: secondStudent.id, courseCode: "CS-302", courseName: "Operating Systems",
      instructor: teacherUser.name, attendance: 88
    });
    console.log('🎓 Seeded Student Courses');

    // 4. Seed Progress Records for Student
    await Progress.create({
      studentId: studentId,
      courseCode: "CS-301",
      completionPercentage: 75,
      attendancePercentage: 92,
      assignmentScore: 85,
      quizScore: 90
    });

    await Progress.create({
      studentId: studentId,
      courseCode: "CS-302",
      completionPercentage: 60,
      attendancePercentage: 88,
      assignmentScore: 78,
      quizScore: 82
    });

    await Progress.create({
      studentId: studentId,
      courseCode: "CS-303",
      completionPercentage: 40,
      attendancePercentage: 95,
      assignmentScore: 90,
      quizScore: 85
    });

    console.log('📈 Seeded Course Progress Records');

    // 5. Seed Student Assignments
    await Assignment.create({
      studentId: studentId,
      course: "CS-301",
      title: "Binary Tree Reconstruction",
      description: "Implement reconstruction of binary trees from preorder and inorder traversals.",
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      status: "Pending"
    });

    await Assignment.create({
      studentId: studentId,
      course: "CS-302",
      title: "Producer-Consumer Simulation",
      description: "Code process synchronization solution for producer-consumer using mutex lock.",
      dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // Past due
      submissionText: "function runSimulation() { console.log('Successfully simulated semaphores'); }",
      marks: 47,
      feedback: "Great job simulating Process Synchronization with clean logic.",
      status: "Reviewed"
    });

    console.log('📝 Seeded Assignments');

    // 5b. Seed Faculty Assignment Submissions (for the teacher to grade)
    await FacultyAssignment.create({
      studentName: "Vikash Kumar",
      assignmentTitle: "Binary Tree Reconstruction",
      submittedDate: new Date(),
      status: "PENDING",
      grade: null,
      feedback: ""
    });

    await FacultyAssignment.create({
      studentName: "Vikash Kumar",
      assignmentTitle: "Producer-Consumer Simulation",
      submittedDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      status: "EVALUATED",
      grade: 47,
      feedback: "Great job simulating Process Synchronization with clean logic.",
      evaluatedAt: new Date()
    });

    console.log('🧑‍🏫 Seeded Faculty Assignment Submissions');

    // 6. Seed AI Notes (generated study materials)
    await AINotes.create({
      studentId: studentId,
      title: "Process Synchronization & Semaphores",
      subject: "Operating Systems",
      content: "Process synchronization refers to the coordination of execution of multiple processes in a multi-process system to ensure that they do not access shared data simultaneously.",
      aiSummary: "Process Synchronization resolves race conditions. Key mechanisms include Semaphores (Mutex locks), critical section solutions, and coordination techniques.",
      tags: ["OS", "Semaphores", "Concurrency"],
      status: "Processed"
    });

    await AINotes.create({
      studentId: studentId,
      title: "Binary Search Tree Analysis",
      subject: "Data Structures",
      content: "A Binary Search Tree (BST) is a node-based binary tree data structure which has the following properties: The left subtree of a node contains only nodes with keys lesser than the node's key.",
      aiSummary: "BST average time complexities: Search O(log n), Insert O(log n), Delete O(log n). Worst case O(n) for skewed trees.",
      tags: ["Trees", "Algorithms", "Binary Search"],
      status: "Processed"
    });

    console.log('💡 Seeded AI Notes');

    // 7. Seed AI Quizzes
    await AIQuiz.create({
      studentId: studentId,
      title: "Binary Search Concepts",
      subject: "DSA",
      difficulty: "Medium",
      questions: [
        {
          question: "What is the worst-case time complexity of Binary Search?",
          options: ["O(1)", "O(n)", "O(log n)", "O(n log n)"],
          correctAnswer: "O(log n)", studentAnswer: "O(log n)",
          marks: 1
        },
        {
          question: "Which of the following is a prerequisite for Binary Search?",
          options: ["Unsorted Array", "Sorted Array", "Linked List", "Graph"],
          correctAnswer: "Sorted Array", studentAnswer: "Sorted Array",
          marks: 1
        }
      ],
      totalMarks: 2,
      obtainedMarks: 2,
      status: "Completed"
    });

    console.log('⚡ Seeded AI Quizzes');

    // 8. Seed Lecture Library
    await LectureLibrary.create({
      title: "Process Synchronization and Mutex Semaphores",
      courseCode: "CS-302",
      facultyId: teacherId, facultyName: teacherUser.name,
      resourceType: "VIDEO",
      resourceUrl: "uploads/sample_lecture.mp4",
      uploadDate: new Date()
    });

    await LectureLibrary.create({
      title: "Introduction to Recursion & Divide-and-Conquer",
      courseCode: "CS-301",
      facultyId: teacherId, facultyName: teacherUser.name,
      resourceType: "NOTES",
      resourceUrl: "uploads/recursion_notes.pdf",
      uploadDate: new Date()
    });

    console.log('🎥 Seeded Lecture Library');

    // 9. Seed Notifications
    await Notification.create({
      studentId: studentId,
      title: "New Lecture Published",
      message: "Dr. A. K. Sharma has uploaded a new lecture on Process Synchronization.",
      isRead: false
    });

    await Notification.create({
      studentId: studentId,
      title: "Assignment Graded",
      message: "Your Producer-Consumer simulation assignment has been reviewed by your instructor.",
      isRead: true
    });

    console.log('🔔 Seeded Notifications');

    // 10. Seed Content Moderation Items
    await LectureLibrary.create({
      title: "Recursion study guide for review", courseCode: "CS-301",
      facultyId: teacherId, facultyName: teacherUser.name, resourceType: "PDF",
      resourceUrl: "uploads/recursion_notes.pdf", published: false, moderationStatus: "Pending"
    });
    console.log('🛡️ Seeded a lecture for moderation');

    // 11. Seed Conversations
    await FacultyConversation.create({
      courseCode: "CS-301", facultyId: teacherId, studentId,
      studentName: "Vikash Kumar",
      subject: "Doubt about Assignment 4 (Binary Tree)",
      unread: true,
      messages: [
        {
          sender: "student",
          text: "Hello professor, I am getting a stack overflow exception when reconstructing the binary tree from pre-order and in-order traversals. Can you please check my approach?",
          time: "10:30 AM"
        }
      ]
    });

    await FacultyConversation.create({
      courseCode: "CS-302", facultyId: teacherId, studentId: secondStudent.id,
      studentName: "Anjali Sharma",
      subject: "Operating Systems Lecture Notes Request",
      unread: false,
      messages: [
        {
          sender: "student",
          text: "Respected Sir, could you please upload the slides for yesterday's Process Synchronization class? I want to revise for the quiz.",
          time: "Yesterday, 4:15 PM"
        },
        {
          sender: "faculty",
          text: "Sure, I have started processing the lecture video, the notes and quiz sets will be available shortly on the platform.",
          time: "Yesterday, 5:00 PM"
        }
      ]
    });
    console.log('💬 Seeded Faculty Conversations');

    console.log('🏁 Seeding finished successfully!');
    await mongoose.connection.close();
    process.exit(0);

  } catch (err) {
    console.error('❌ Seeding failed:', err.message);
    process.exit(1);
  }
};

seedDB();
