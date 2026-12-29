import { asList } from "./list.js";

export async function fetchRebalanceData(entities, examIds) {
  const [examResults, topics, scheduledItems] = await Promise.all([
    entities.Exam.filter({ id: { $in: examIds } }),
    entities.Topic.filter({ exam_id: { $in: examIds } }),
    entities.ScheduledItem.filter({ exam_id: { $in: examIds } }),
  ]);

  const examById = new Map(asList(examResults).map((exam) => [exam.id, exam]));
  const topicsByExam = new Map();
  for (const topic of asList(topics)) {
    const group = topicsByExam.get(topic.exam_id) || [];
    group.push(topic);
    topicsByExam.set(topic.exam_id, group);
  }
  const itemsByExam = new Map();
  for (const item of asList(scheduledItems)) {
    const group = itemsByExam.get(item.exam_id) || [];
    group.push(item);
    itemsByExam.set(item.exam_id, group);
  }

  const exams = [];
  const items = [];
  for (const examId of examIds) {
    const exam = examById.get(examId);
    if (!exam) continue;
    exams.push(exam);
    const topicById = new Map((topicsByExam.get(examId) || []).map((topic) => [topic.id, topic]));
    for (const item of itemsByExam.get(examId) || []) {
      items.push({ ...item, topic: topicById.get(item.topic_id) });
    }
  }

  return { exams, items };
}
