import { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { CourseSetup } from '@/application/course/usecases/CourseSurveyUseCase'
import { MAX_AREA_LENGTH, MAX_AVOID_LENGTH } from '@/domain/course/entities/CourseAnswers'
import { COURSE_LABELS } from '@/domain/course/entities/courseLabels'
import { SURVEY_STEPS, SurveyStep, useCourseSurvey } from '@/hooks/useCourseSurvey'
import { Icon, IconName } from '../ui/Icon'
import { Button, Card, Field, Notice, Txt } from '../ui/primitives'
import { Screen, ScreenFooter } from '../ui/Screen'
import { borders, colors, formRow, radius, shadows, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { MonthGrid, MonthNavigation } from './MonthGrid'
import { SurveyOptionGrid, SurveyOptionList, SurveyProgress } from './SurveyChoices'

const QUESTIONS: Record<SurveyStep, { name: string; title: string; icon: IconName; hint?: string }> = {
  date: { name: '날짜', title: '언제 만나요?', icon: 'calendar_today' },
  area: {
    name: '지역',
    title: '어디서 만나요?',
    icon: 'location_on',
    hint: '비워 두면 가까운 곳에서 찾아요',
  },
  mood: { name: '분위기', title: '어떤 분위기가 좋아요?', icon: 'favorite', hint: '여러 개 선택' },
  food: { name: '음식', title: '뭐 먹고 싶어요?', icon: 'restaurant', hint: '여러 개 선택' },
  budget: { name: '예산', title: '둘이 합쳐 얼마쯤 쓸까요?', icon: 'verified' },
  transport: { name: '이동', title: '어떻게 다녀요?', icon: 'directions_walk' },
}

const USED_UP = '오늘 추천을 모두 썼어요. 내일 다시 받을 수 있어요.'

type Survey = ReturnType<typeof useCourseSurvey>

export function CourseSurvey({ setup }: { setup: CourseSetup }) {
  const survey = useCourseSurvey(setup)
  const { step } = survey
  if (!step) return <Summary survey={survey} remaining={setup.remaining} />

  const question = QUESTIONS[step]
  return (
    <Screen
      // A new question starts at the top.
      key={step}
      header={
        <>
          <Txt variant="labelLg" color={colors.inkSoft} tabular>
            {survey.isEditing ? '답 바꾸기' : `질문 ${survey.stepNumber}/${SURVEY_STEPS.length}`}
          </Txt>
          <RemainingPill remaining={setup.remaining} />
        </>
      }
      footer={
        <ScreenFooter>
          {survey.back && <Button kind="outline" label="이전" onPress={survey.back} />}
          <Button
            kind="charcoal"
            label={survey.isEditing ? '완료' : survey.summary[step] ? '다음' : '건너뛰기'}
            disabled={step === 'date' && survey.isPastDate}
            onPress={survey.next}
            style={styles.grow}
          />
        </ScreenFooter>
      }
    >
      {!survey.isEditing && (
        <SurveyProgress current={survey.stepNumber} total={SURVEY_STEPS.length} />
      )}
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Icon name={question.icon} size={20} color={colors.primary} />
        </View>
        <View style={styles.question}>
          <Txt variant="overline" color={colors.onPrimaryTint}>
            {question.name}
          </Txt>
          <Txt variant="headlineLg" accessibilityRole="header">
            {question.title}
          </Txt>
          {question.hint && (
            <Txt variant="bodyMd" color={colors.inkSoft}>
              {question.hint}
            </Txt>
          )}
        </View>
      </View>
      {/* Said before the questions, not after six answers. */}
      <Notice message={step === 'date' && setup.remaining === 0 ? USED_UP : null} />
      <Answer step={step} survey={survey} partnerAvoid={setup.partnerAvoid} />
    </Screen>
  )
}

function RemainingPill({ remaining }: { remaining: number }) {
  const isEmpty = remaining === 0
  return (
    <View style={[styles.pill, isEmpty ? styles.pillEmpty : styles.pillActive]}>
      <Txt variant="labelSmStrong" color={isEmpty ? colors.onPrimaryTint : colors.inkSoft} tabular>
        오늘 {remaining}번 남음
      </Txt>
    </View>
  )
}

function Answer({
  step,
  survey,
  partnerAvoid,
}: {
  step: SurveyStep
  survey: Survey
  partnerAvoid: string
}) {
  const { answers, update, calendar } = survey
  switch (step) {
    case 'date':
      return (
        <>
          <Card style={styles.monthCard}>
            <View style={styles.monthHeader}>
              <Txt variant="titleLg" tabular>
                {calendar.formatTitle()}
              </Txt>
              <MonthNavigation calendar={calendar} />
            </View>
            <MonthGrid mode="picker" calendar={calendar} />
          </Card>
          <Notice message={survey.isPastDate ? '지난 날은 추천할 수 없어요.' : null} />
          <Group label="시간대">
            <SurveyOptionList
              labels={COURSE_LABELS.timeSlot}
              selected={answers.timeSlot}
              onChange={(timeSlot) => update({ timeSlot })}
            />
          </Group>
        </>
      )
    case 'area':
      return (
        <Card style={styles.inputCard}>
          <Field
            label="지역"
            icon="location_on"
            placeholder="예: 성수동, 부산 해운대"
            maxLength={MAX_AREA_LENGTH}
            returnKeyType="done"
            value={answers.area}
            onChangeText={(area) => update({ area })}
          />
        </Card>
      )
    case 'mood':
      return (
        <SurveyOptionGrid
          labels={COURSE_LABELS.moods}
          selected={answers.moods}
          onChange={(moods) => update({ moods })}
          other={{
            text: answers.moodOther,
            placeholder: '예: 빈티지한, 야경이 예쁜',
            onChange: (moodOther) => update({ moodOther }),
          }}
        />
      )
    case 'food':
      return (
        <>
          <SurveyOptionGrid
            labels={COURSE_LABELS.foods}
            selected={answers.foods}
            onChange={(foods) => update({ foods })}
            other={{
              text: answers.foodOther,
              placeholder: '예: 브런치, 멕시칸, 분식',
              onChange: (foodOther) => update({ foodOther }),
            }}
          />
          <Card style={styles.inputCard}>
            <Field
              label="피하고 싶은 것"
              placeholder="예: 땅콩, 날것, 매운 음식"
              maxLength={MAX_AVOID_LENGTH}
              returnKeyType="done"
              value={answers.avoid}
              onChangeText={(avoid) => update({ avoid })}
            />
            <Txt variant="bodySm" color={colors.inkSoft}>
              상대방이 추천받을 때도 함께 피해요.
            </Txt>
            {Boolean(partnerAvoid) && (
              <View style={styles.partnerNote}>
                <Txt variant="bodySm" color={colors.onWarningTint}>
                  상대방이 피하는 것: {partnerAvoid}
                </Txt>
              </View>
            )}
          </Card>
        </>
      )
    case 'budget':
      return (
        <SurveyOptionList
          labels={COURSE_LABELS.budget}
          selected={answers.budget}
          onChange={(budget) => update({ budget })}
          other={{
            text: answers.budgetOther,
            placeholder: '예: 3만 원 안쪽, 기념일이라 20만 원',
            onChange: (budgetOther) => update({ budgetOther }),
          }}
        />
      )
    case 'transport':
      return (
        <SurveyOptionList
          labels={COURSE_LABELS.transport}
          selected={answers.transport}
          onChange={(transport) => update({ transport })}
          other={{
            text: answers.transportOther,
            placeholder: '예: 자전거, 택시 위주',
            onChange: (transportOther) => update({ transportOther }),
          }}
        />
      )
  }
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Txt variant="labelMd" color={colors.inkSoft}>
        {label}
      </Txt>
      {children}
    </View>
  )
}

function Summary({ survey, remaining }: { survey: Survey; remaining: number }) {
  const isUsedUp = remaining === 0
  return (
    <Screen
      header={
        <>
          <Txt variant="labelLg" color={colors.inkSoft}>
            답 확인
          </Txt>
          <RemainingPill remaining={remaining} />
        </>
      }
      footer={
        <ScreenFooter>
          <Button
            kind="charcoal"
            label={isUsedUp ? '오늘은 다 썼어요' : `코스 추천받기 · 오늘 ${remaining}번 남음`}
            disabled={isUsedUp || survey.isPastDate}
            onPress={survey.submit}
            style={styles.grow}
          />
        </ScreenFooter>
      }
    >
      <View style={styles.question}>
        <Txt variant="overline" color={colors.onPrimaryTint}>
          맞춤 코스 준비 완료
        </Txt>
        <Txt variant="headlineLg" accessibilityRole="header">
          이대로 찾아볼까요?
        </Txt>
        {isUsedUp && <Txt color={colors.inkSoft}>{USED_UP}</Txt>}
      </View>
      <Notice message={survey.error} />
      <Card style={styles.summary}>
        {SURVEY_STEPS.map((step, index) => {
          const question = QUESTIONS[step]
          const value = survey.summary[step]
          const hasValue = value !== ''
          return (
            <Touchable
              key={step}
              accessibilityRole="button"
              accessibilityLabel={`${question.name} ${value || '상관없음'}, 바꾸기`}
              onPress={() => survey.edit(step)}
              style={[formRow, styles.summaryRow, index === 0 && styles.firstRow]}
            >
              <View style={[styles.rowIcon, hasValue && styles.rowIconFilled]}>
                <Icon
                  name={question.icon}
                  size={16}
                  color={hasValue ? colors.onPrimaryTint : colors.inkMuted}
                />
              </View>
              <Txt variant="labelMd" color={colors.inkSoft}>
                {question.name}
              </Txt>
              <Txt
                variant={hasValue ? 'titleMd' : 'bodyMd'}
                color={hasValue ? colors.ink : colors.inkMuted}
                style={styles.summaryValue}
              >
                {value || '상관없음'}
              </Txt>
              <Icon name="chevron_right" size={18} color={colors.inkSoft} />
            </Touchable>
          )
        })}
      </Card>
    </Screen>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingTop: space.xs },
  heroIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
  },
  question: { flex: 1, gap: 4 },
  pill: { paddingHorizontal: space.md, paddingVertical: 4, borderRadius: radius.full },
  pillActive: { backgroundColor: colors.track },
  pillEmpty: { backgroundColor: colors.primaryTint },
  group: { gap: space.md },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthCard: { gap: space.md, padding: space.lg, borderRadius: radius.xl, ...shadows.card },
  inputCard: { gap: space.sm, padding: space.lg, borderRadius: radius.xl, ...shadows.card },
  partnerNote: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: colors.warningTint,
    borderRadius: radius.md,
  },
  summary: {
    padding: 0,
    gap: 0,
    borderWidth: borders.hairline,
    borderColor: colors.hairline,
    borderRadius: radius.xl,
    overflow: 'hidden',
    ...shadows.card,
  },
  summaryRow: { minHeight: 58, paddingVertical: space.md },
  firstRow: { borderTopWidth: 0 },
  rowIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.full,
  },
  rowIconFilled: { backgroundColor: colors.primaryTint },
  summaryValue: { flex: 1, textAlign: 'right' },
})
