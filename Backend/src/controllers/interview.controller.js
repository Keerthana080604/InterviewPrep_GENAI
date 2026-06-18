const pdf = require("pdf-parse")
const { generateInterviewReport, generateResumePdf } = require("../services/ai.service")
const interviewReportModel = require("../models/interviewReport.model")




/**
 * @description Controller to generate interview report based on user self description, resume and job description.
 */
async function generateInterviewReportController(req, res) {
    try {
        const { selfDescription, jobDescription } = req.body

        // ✅ Validate jobDescription is always present
        if (!jobDescription?.trim()) {
            return res.status(400).json({ message: "Job description is required" })
        }

        // ✅ Require at least one of: resume file OR selfDescription
        if (!req.file && !selfDescription?.trim()) {
            return res.status(400).json({ 
                message: "Either a resume PDF or a self description is required" 
            })
        }

        // ✅ Only parse PDF if file was actually uploaded
        let resumeText = ""
        if (req.file) {
            if (req.file.mimetype !== "application/pdf") {
                return res.status(400).json({
                    message: "Only PDF resumes are supported. Please upload a valid PDF file."
                })
            }

            try {
                const resumeContent = await pdf(req.file.buffer)
                resumeText = resumeContent.text
            } catch (parseError) {
                console.error("Resume parsing error:", parseError)
                return res.status(400).json({
                    message: "Unable to parse the uploaded resume. Please upload a valid PDF file."
                })
            }
        }

        const interViewReportByAi = await generateInterviewReport({
            resume: resumeText,
            selfDescription,
            jobDescription
        })

        const interviewReport = await interviewReportModel.create({
            user: req.user.id,
            resume: resumeText,
            selfDescription,
            jobDescription,
            ...interViewReportByAi
        })

        res.status(201).json({
            message: "Interview report generated successfully.",
            interviewReport
        })
    } catch (error) {
        console.error("Error in generateInterviewReportController:", error)
        
        // Handle Gemini API rate limits (429) or other API errors
        if (error.status === 429 || error.statusCode === 429 || error.message?.includes("429") || error.message?.includes("Quota exceeded") || error.message?.includes("RESOURCE_EXHAUSTED")) {
            return res.status(429).json({
                message: "Gemini API rate limit exceeded (Too Many Requests). Please wait a minute before trying again, or configure your own personal GOOGLE_GENAI_API_KEY in the Backend .env file."
            })
        }

        res.status(500).json({
            message: "An error occurred while generating the interview report. Please try again.",
            error: error.message
        })
    }
}

/**
 * @description Controller to get interview report by interviewId.
 */
async function getInterviewReportByIdController(req, res) {

    const { interviewId } = req.params

    const interviewReport = await interviewReportModel.findOne({ _id: interviewId, user: req.user.id })

    if (!interviewReport) {
        return res.status(404).json({
            message: "Interview report not found."
        })
    }

    res.status(200).json({
        message: "Interview report fetched successfully.",
        interviewReport
    })
}


/** 
 * @description Controller to get all interview reports of logged in user.
 */
async function getAllInterviewReportsController(req, res) {
    const interviewReports = await interviewReportModel.find({ user: req.user.id }).sort({ createdAt: -1 }).select("-resume -selfDescription -jobDescription -__v -technicalQuestions -behavioralQuestions -skillGaps -preparationPlan")

    res.status(200).json({
        message: "Interview reports fetched successfully.",
        interviewReports
    })
}


/**
 * @description Controller to generate resume PDF based on user self description, resume and job description.
 */
async function generateResumePdfController(req, res) {
    const { interviewReportId } = req.params

    const interviewReport = await interviewReportModel.findById(interviewReportId)

    if (!interviewReport) {
        return res.status(404).json({
            message: "Interview report not found."
        })
    }

    const { resume, jobDescription, selfDescription } = interviewReport

    const pdfBuffer = await generateResumePdf({ resume, jobDescription, selfDescription })

    res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename=resume_${interviewReportId}.pdf`
    })

    res.send(pdfBuffer)
}

module.exports = { generateInterviewReportController, getInterviewReportByIdController, getAllInterviewReportsController, generateResumePdfController }