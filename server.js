const { MongoClient } = require("mongodb");
const express = require('express');
const session = require('cookie-session');
const bodyParser = require('body-parser');
const app = express();
const port = 8099;

const uri = "mongodb+srv://0426yau_db_user:lharg3CYJnECxMwO@cluster0.jgwckkj.mongodb.net/?appName=Cluster0";
const client = new MongoClient(uri);
const dbName = 'serverDB';
const collectionName = "data";

const SECRETKEY = 'I want to pass COMPS381F';

let registermode = false;

app.set('view engine', 'ejs');
app.use(session({ name: 'loginSession', keys: [SECRETKEY] }));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.get('/', async (req, res) => {
    if (!req.session.authenticated) {
        return res.redirect('/login');
    }

    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);

        if (req.session.role === 'Teacher') {
            const students = await usersCollection.find({ role: 'Student' }).toArray(); 
            return res.render('teacher', { name: req.session.username, role: req.session.role, students });
        } else if (req.session.role === 'Student') {
            const studentData = await usersCollection.findOne({ username: req.session.username });
            return res.render('student', { name: req.session.username, role: req.session.role, studentData });
        } else {
            return res.status(403).send("Access denied.");
        }
    } catch (error) {
        console.error("An error occurred while retrieving data:", error);
        return res.status(500).send("Internal server error");
    } finally {
        await client.close();
    }
});

app.get('/login', (req, res) => {
    const errorMessage = req.query.error || '';
    res.status(200).render('login', { errorMessage }); 
});

app.post("/login", async (req, res) => {
    const { name, password } = req.body;

    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);

        const user = await usersCollection.findOne({ username: name });
        
        if (user && user.password === password) {
            req.session.authenticated = true;
            req.session.username = user.username;
            req.session.role = user.role;

            return res.redirect("/"); 
        }
        
        return res.redirect('/login?error=User does not exist or password is incorrect.');
    } catch (error) {
        console.error("An error occurred while logging in:", error);
        res.status(500).send("Internal server error.");
    } finally {
        await client.close();
    }
});

app.get('/logout', (req, res) => {
    req.session = null;
    res.redirect('/');
});

app.get('/registration', (req, res) => {
    registermode = true;
    res.status(200).render('registration', {});
});

app.post('/registration', async (req, res) => {
    res.redirect('/register');
});

app.get('/backtologin', (req, res) => {
    registermode = false;
    res.status(200).render('backtologin', {});
});

app.post('/backtologin', async (req, res) => {
    res.redirect('/login');
});

app.get('/register', (req, res) => {
    const errorMessage = req.query.error || ''; 
    res.status(200).render('register', { errorMessage }); 
});

app.post('/register', async (req, res) => {
    const { fname, name, password, gender, role } = req.body; 

    if (!fname || !name || !password || !role) {
        return res.redirect('/register?error=All fields are required.'); 
    }

    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);
  
        const existingUser = await usersCollection.findOne({ username: name });
        if (existingUser) {
            return res.redirect('/register?error=User already exists.'); 
        }

        await usersCollection.insertOne({ 
            fullname: fname, 
            username: name, 
            password: password, 
            gender: gender,
            role: role  
        });
        res.redirect('/'); 
    } catch (error) {
        console.error("An error occurred during registration:", error);
        res.status(500).send("Internal server error.");
    } finally {
        await client.close();
    }
});

app.get('/studentdata/:username', async (req, res) => {
    if (!req.session.authenticated || req.session.role !== 'Teacher') {
        return res.redirect('/login?error=Please log in to your teacher account first.');
    }

    const { username } = req.params;

    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);

        const studentData = await usersCollection.findOne({ username: username }); 
        if (studentData) {
            res.status(200).render('studentdata', { student: studentData }); 
        } else {
            res.status(404).send("Student not found.");
        }
    } catch (error) {
        console.error("An error occurred while retrieving student data:", error);
        res.status(500).send("Internal server error.");
    } finally {
        await client.close();
    }
});

app.put('/studentdata/:username', async (req, res) => {
    const { username } = req.params;
    const { courseID } = req.body; 

    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);

        const result = await usersCollection.updateOne(
            { username: username },
            { $set: { courseID: courseID } }
        );

        if (result.matchedCount === 1) {
            res.status(200).send({ message: "Course ID updated successfully." });
        } else {
            res.status(404).send({ message: "Student not found." });
        }
    } catch (error) {
        console.error("An error occurred while updating course ID:", error);
        res.status(500).send("Internal server error.");
    } finally {
        await client.close();
    }
});

app.delete('/studentdata/:username', async (req, res) => {
    const { username } = req.params;

    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);

        const result = await usersCollection.deleteOne({ username: username });

        if (result.deletedCount === 1) {
            res.status(200).send({ message: "Student deleted successfully." });
        } else {
            res.status(404).send({ message: "Student not found." });
        }
    } catch (error) {
        console.error("An error occurred while deleting student data:", error);
        res.status(500).send("Internal server error.");
    } finally {
        await client.close();
    }
});

app.get('/search', (req, res) => {
    res.render('search', { name: req.session.username }); 
});

app.get('/search-student', async (req, res) => {
    const gender = req.query.gender;
    const courseID = req.query.courseID;

    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);

        const filter = { role: 'Student' };

        if (gender === "Male" || gender === "Female") {
            filter.gender = gender; 
        }

        if (courseID) {
            filter.courseID = courseID; 
        }

        const students = await usersCollection.find(filter).toArray();

        res.json(students);
    } catch (error) {
        console.error("An error occurred while searching for students:", error);
        res.status(500).send("Internal server error.");
    } finally {
        await client.close();
    }
});




app.post('/attendance/:username', async (req, res) => {
    const { username } = req.params;

    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);

        const studentData = await usersCollection.findOne({ username: username });

        if (studentData.attendanceRecorded) {
            return res.status(400).send("Attendance has already been recorded.");
        }

        const currentTime = new Date();

        await usersCollection.updateOne(
            { username: username },
            { $set: { attendanceRecorded: true, attendanceTime: currentTime } }
        );

        res.status(200).send("Attendance recorded successfully.");
    } catch (error) {
        console.error("An error occurred while recording attendance:", error);
        res.status(500).send("Internal server error.");
    } finally {
        await client.close();
    }
});

app.post('/reset-attendance', async (req, res) => {
    try {
        await client.connect();
        const db = client.db(dbName);
        const usersCollection = db.collection(collectionName);

        const result = await usersCollection.updateMany(
            { role: 'Student' },  
            { $set: { attendanceRecorded: false, attendanceTime: null } } 
        );

        res.status(200).send({ message: "All attendance records have been reset." });
    } catch (error) {
        console.error("An error occurred while resetting attendance records:", error);
        res.status(500).send({ message: "Internal server error." });
    } finally {
        await client.close();
    }
});

app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}/`);
});



