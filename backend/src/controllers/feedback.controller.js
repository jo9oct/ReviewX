import { sendFeedbackEmail } from "../email/emails.js";
import { Feedback } from "../database/models/feedback.model.js";
import { sanitizeObject } from "../utils/sanitize.utils.js";
import { feedbackSchema } from "../validation/feedback.validation.js";

export const submitFeedback = async (req, res) => {
  const { error, value } = feedbackSchema.validate(sanitizeObject(req.body));
  if (error) {
    return res.status(400).json({
      success: false,
      message: error.details?.[0]?.message || "Invalid feedback.",
    });
  }

  try {
    await Feedback.create({
      userId: req.user?._id ?? null,
      userName: req.user?.name || req.user?.userName || "",
      email: value.email || req.user?.email || "",
      category: value.category,
      message: value.message,
    });
  } catch (error) {
    console.error("Feedback save failed.", error.code || "FEEDBACK_SAVE_ERROR");
    return res.status(500).json({
      success: false,
      message: "Feedback could not be saved right now. Please try again later.",
    });
  }

  let emailNotificationSent = true;
  try {
    await sendFeedbackEmail(value);
  } catch (error) {
    console.error("Feedback email failed.", error.code || "EMAIL_ERROR");
    emailNotificationSent = false;
  }

  return res.status(200).json({
    success: true,
    message: emailNotificationSent
      ? "Thank you. Your feedback has been sent."
      : "Your feedback was saved, but the notification email could not be sent.",
    emailNotificationSent,
  });
};
