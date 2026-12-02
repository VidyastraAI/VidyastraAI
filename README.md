# 🎓 VidyAstra AI

> An AI-powered personalized learning platform of NITJ that transforms educational content into intelligent, interactive, and personalized learning experiences using OCR, Computer Vision, Retrieval-Augmented Generation (RAG), and Large Language Models (LLMs).

---

## 📖 Overview

VidyAstra AI helps students learn more effectively from PDFs, notes, images, and study materials. The platform leverages modern AI technologies to extract knowledge, generate summaries, answer questions, create quizzes, and provide personalized learning assistance.

---

## ✨ Features

* 📄 OCR-Based Text Extraction
* 👁️ Vision-Based Content Understanding
* 📝 AI-Powered Summarization
* 🔍 Semantic Search
* 🤖 Intelligent Question Answering
* 🎯 Automatic Quiz Generation
* 📚 Personalized Learning Assistance
* ⚡ Batch Document Processing

---

## 🏗️ Architecture

<img width="1536" height="1024" alt="VidyAstra_AI_Model_Design" src="https://github.com/user-attachments/assets/2f1b3b7e-16fe-4309-91c5-97dbac25cf55" />

---

## 🧠 AI Workflow

### 1. Content Upload

Users upload:

* PDFs
* Notes
* Images
* Lecture Slides
* Study Materials

### 2. OCR Processing

Extract textual information from scanned documents and images.

### 3. Vision Understanding

Analyze diagrams, charts, screenshots, and educational visuals using Vision Language Models.

### 4. Content Processing

Classify, organize, and structure educational content.

### 5. Embedding Generation

Convert content into vector embeddings for semantic retrieval.

### 6. Retrieval-Augmented Generation (RAG)

Retrieve relevant context from the knowledge base before generating responses.

### 7. AI Response Generation

Generate:

* Notes
* Summaries
* Explanations
* Quizzes
* Question Answers

---

## 🤖 Core AI Components

| Component       | Purpose                                   |
| --------------- | ----------------------------------------- |
| OCR Engine      | Text extraction from images and documents |
| Qwen2.5-VL      | Visual content understanding              |
| Embedding Model | Semantic representation of content        |
| Vector Database | Storage and retrieval of embeddings       |
| RAG Pipeline    | Context retrieval and grounding           |
| LLM             | Response generation and reasoning         |

---

## 🛠️ Tech Stack

### Frontend

* React.js
* Tailwind CSS

### Backend

* Node.js
* Express.js
* FastAPI

### AI & Machine Learning

* Qwen2.5-VL
* OCR
* RAG
* Embedding Models
* Large Language Models (LLMs)

### Database

* MongoDB
* Vector Database

---

## 🚀 Use Cases

* Smart Study Assistant
* Automated Note Generation
* AI-Powered Question Answering
* Quiz & Assessment Generation
* Educational Content Summarization
* Personalized Learning Platform

---

## 🔮 Future Enhancements

* Voice-Based AI Tutor
* Multi-Language Support
* Mobile Application

---

## ⭐ Support

If you found this project useful:

* Star the repository ⭐
* Fork the project 🍴
* Contribute improvements 🚀

---

## Local development

Install MongoDB, a supported Node.js version for the frontend, and Python. From the repository root on Windows:

```powershell
npm --prefix backend ci
npm --prefix frontend ci
python -m venv AI_Architecture\venv
AI_Architecture\venv\Scripts\python.exe -m pip install -r AI_Architecture\requirements.txt
```

Set `MONGO_URI` and a strong `JWT_SECRET` in `backend/.env`. Set `GEMINI_API_KEY` in `AI_Architecture/.env`. Set `FRONTEND_URL` in the backend if the frontend runs outside `http://localhost:5173`. Password recovery requires working `SMTP_HOST`, `SMTP_PORT`, `SMTP_EMAIL`, `SMTP_PASSWORD`, and `FROM_EMAIL` settings. `FROM_NAME` sets the display name.

Run `run_project.bat` and open `http://127.0.0.1:5173`. The launcher starts Express on port 5000, FastAPI on loopback port 8000, and Vite on port 5173. Express and the loopback worker share a generated credential in the ignored `AI_Architecture/.service-token` file. For a remote worker, set the same `AI_SERVICE_TOKEN` in both service environments and keep the worker private.

For a separately hosted frontend, set `FRONTEND_URL` in `backend/.env` to its public URL. The API uses that origin for CORS unless `ALLOWED_ORIGIN` overrides it. With neither setting, development allows both local Vite addresses on port 5173 and production supports same-origin hosting. The API accepts up to 1 MiB of JSON per request. Lecture files use multipart uploads with a separate limit. Media links expire and are checked against the account’s current course permissions on each request. Reload the Lecture Library if a link you opened before upgrading no longer works.

Gemini is optional for text generation. When it is unavailable, the worker uses the cached `Qwen/Qwen2.5-3B-Instruct` model for quizzes, tutor answers, and faculty assistance. Set `AI_TEXT_PROVIDER=local` in `AI_Architecture/.env` to use Qwen directly. The local model must be downloaded to the Hugging Face cache before offline use. A CPU quiz can take about a minute. Visual analysis uses Gemini when available. Local lecture processing uses the audio transcript when visual analysis is unavailable. Videos without an audio track can still produce notes from readable slide text. If neither speech nor slide text is available, the job reports a readable error.

Faculty can record a classroom with their browser camera and microphone or upload an existing video. The recorder supports a local download and optional live captions in browsers with speech recognition. The processing worker transcribes uploaded recordings with Whisper and generates notes, flashcards, quizzes and exercises from speech and slide text. Text, Markdown, DOCX and PDF uploads also support course-grounded questions. The Processing Center shows job progress. If only the quiz and flashcards failed, **Retry quiz** keeps the existing notes and retries only the missing practice materials. For a full processing failure, use the full retry instead.

Students can generate practice quizzes, take faculty-published quizzes, review saved scores, ask the tutor follow-up questions and submit assignments. Faculty can review submissions, draft feedback and publish grades. Late submissions remain allowed and are labeled **Late** based on the server-recorded submission time. Admins can link courses to faculty accounts, enroll students under **Course Management**, review learning materials and create an application backup under **System Management**.

Open **Faculty → AI Assistant** to start a fresh chat. Use **History** to continue a saved conversation or delete one after confirming; the previous single conversation is under **Previous assistant chat**. History is per faculty account, retains up to 16 new chats with up to 24 messages each, and follows the existing conversation-history preference.

### Semester classes and registration

In **Admin → Course Management**, create the catalog subjects. Open **Academic classes → Set up a semester curriculum**, enter the program, academic term, semester and sections, then select their required subjects. Saving the same curriculum again adds the selected subjects and sections. Students already in the class receive the additions.

In **User Management**, register or edit a student and select **Academic class** to preview and assign their required courses. Public student registrations can be placed here after signup. Use the individual enrollment form in Course Management for electives. For a faculty account, select the subject and section checkboxes under **Teaching assignments**. To reassign a section, clear it from its current instructor first.

Faculty can filter attendance and submissions by course and section. When creating an assignment or uploading a lecture or handout, choose the primary course and check any other sections of that subject that should receive it. Each section has its own roster and publication record. One upload uses one processing job across its selected sections.

Create the destination curriculum before using **Promote a class**. Choose the next semester of the same program in a different term. Previous required courses are marked completed, and prior grades, attendance, submissions and individual electives are preserved.

### Existing courses

New assignments of course ownership use faculty account IDs. Legacy courses can be accessed by an instructor whose name matches uniquely. From the backend directory, run `node scripts/link-course-instructors.js` for a read-only report. After reviewing the matches and taking a backup, add `--apply` to link unique matches. Use the account picker in **Course Management** for the remaining courses. Existing student enrollments continue to use their course codes.

### Optional notifications

Email verification and password recovery use the SMTP details in admin settings or the backend environment. With `NOTIFICATION_DELIVERY_ENABLED=true` the API also checks opted-in preferences every 15 minutes. It sends one weekly progress email per student, texts students about assignments due within 24 hours and texts opted-in faculty about new submissions. SMS needs `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` and a recipient number with a country code. [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource)

### Application backups

In **Admin → System Logs**, use **Create Backup Snapshot** for an on-demand backup, or enable automatic backups, choose an interval and save the schedule. Use one backend process for scheduled backups. It checks every 15 minutes while it is running; the schedule intervals are 24 hours, 7 days, or 30 days. Re-save explicitly after upgrading; the previous implicit default does not opt you in.

Snapshots stay on the backend machine in the private `BACKUP_DIR` (default: `backend/backups`). A snapshot includes MongoDB data, uploaded lecture files and persisted AI outputs. The live vector database and environment files are not archived; provision configuration separately and rebuild vector indexes from the recovered sources. Treat the snapshot as sensitive: database records and uploaded files can contain personal data and configuration secrets.

Pause application writes for a recovery-quality snapshot. Before relying on backups, rehearse recovery in an isolated database and empty staging folders, check the archive completion marker and file checksums, and confirm that the recovered lecture files and generated materials open correctly. Do not overwrite the live database or file directories to test a restore.

### Demo data and checks

The optional demo seed includes a narrated synchronization lecture and a recursion handout. From the backend directory, `node seed.js --reset-demo-data` resets the local database named `vidyastra_demo`. Normal startup uses your configured database.

Run `npm --prefix backend test`, `npm --prefix frontend run lint` and `npm --prefix frontend run build` from the repository root. From the backend directory, the following opt-in checks use newly created local test databases and the running AI worker.

- Set `VIDYASTRA_LIVE_TEST=1` and run `node --test test/live-workflows.test.js`. Add `VIDYASTRA_VIDEO_TEST=1` to process the bundled narrated video. With the same live-test setting, `node --test test/notification-delivery.test.js` checks scheduling and deduplication using test-only recipients and in-process transports.
- After building the frontend, set `VIDYASTRA_BROWSER_TEST=1` and run `node --test test/browser-workflows.test.js` with Chrome and Playwright installed. Set `PLAYWRIGHT_MODULE` if Playwright is installed outside the project. The test uses browser test devices for capture.

---

### 🌟 Vision

> Empowering students through AI-driven education by transforming static learning resources into interactive and personalized knowledge experiences.
