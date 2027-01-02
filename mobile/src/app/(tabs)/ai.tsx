import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native'
import { MAX_CHAT_MESSAGE_LENGTH, useAssistantChat } from '@/hooks/useAssistantChat'
import { ChipRow } from '../../ui/ChipRow'
import { Chip, IconButton, Txt } from '../../ui/primitives'
import { Screen } from '../../ui/Screen'
import { colors, MAX_CONTENT_WIDTH, MIN_TOUCH_TARGET, radius, space, typography } from '../../ui/theme'

const WELCOME_MESSAGE =
  '안녕하세요. 두 분의 일정과 데이트를 돕는 우리사이 AI예요. 무엇이든 물어보세요.'

// /api/chat sees only the message text, so these must be answerable without calendar data.
const QUICK_PROMPTS = [
  '성수동 데이트 코스 추천',
  '비 오는 날 뭐 하면 좋을까?',
  '기념일 저녁 아이디어 알려줘',
]

export default function AiScreen() {
  const { messages, input, setInput, isTyping, send } = useAssistantChat(WELCOME_MESSAGE)

  return (
    <Screen
      stickToEnd
      header={
        <View style={styles.titles}>
          <Txt variant="headlineMd" accessibilityRole="header">
            우리사이 AI
          </Txt>
          <Txt variant="bodySm" color={colors.inkSoft}>
            일정과 데이트를 돕는 대화
          </Txt>
        </View>
      }
      footer={
        <View style={styles.footer}>
          <View style={styles.composer}>
            <TextInput
              autoComplete="off"
              accessibilityLabel="질문 입력"
              placeholder="무엇이든 물어보세요"
              placeholderTextColor={colors.inkMuted}
              selectionColor={colors.primary}
              maxLength={MAX_CHAT_MESSAGE_LENGTH}
              returnKeyType="send"
              submitBehavior="submit"
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => void send()}
              style={styles.input}
            />
            <IconButton
              icon="arrow_upward"
              label="전송"
              size={40}
              iconSize={17}
              color={colors.onCharcoal}
              disabled={!input.trim() || isTyping}
              onPress={() => void send()}
              style={styles.send}
            />
          </View>
        </View>
      }
    >
      <ChipRow keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {QUICK_PROMPTS.map((prompt) => (
          <Chip
            key={prompt}
            label={prompt}
            kind="card"
            textVariant="labelSm"
            disabled={isTyping}
            onPress={() => void send(prompt)}
            style={styles.prompt}
          />
        ))}
      </ChipRow>

      <View style={styles.messages}>
        {messages.map((message) =>
          message.senderId ? (
            <View key={message.id} style={styles.mine}>
              <Txt color={colors.onPrimary}>{message.content}</Txt>
            </View>
          ) : (
            <View key={message.id} style={[styles.assistant, message.isError && styles.error]}>
              <Txt variant="labelSm" color={colors.inkSoft}>
                우리사이 AI
              </Txt>
              <Txt
                accessibilityLiveRegion="polite"
                color={message.isError ? colors.onPrimaryTint : colors.ink}
              >
                {message.content}
              </Txt>
            </View>
          )
        )}
        {isTyping && (
          <View style={[styles.assistant, styles.typing]}>
            <ActivityIndicator size="small" color={colors.inkSoft} />
            <Txt variant="bodySm" color={colors.inkSoft}>
              답변을 쓰고 있어요
            </Txt>
          </View>
        )}
      </View>
    </Screen>
  )
}

const bubble = { borderRadius: radius.lg, paddingHorizontal: space.lg } as const

const styles = StyleSheet.create({
  titles: { flexShrink: 1, gap: 2 },
  prompt: { paddingHorizontal: space.md, paddingVertical: space.xs },
  messages: { gap: space.md },
  mine: {
    ...bubble,
    alignSelf: 'flex-end',
    maxWidth: '82%',
    paddingVertical: space.md,
    backgroundColor: colors.primary,
  },
  assistant: {
    ...bubble,
    alignSelf: 'flex-start',
    maxWidth: '88%',
    gap: space.sm,
    paddingVertical: space.lg,
    backgroundColor: colors.track,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  error: { backgroundColor: colors.primaryTint },
  typing: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md },
  footer: { backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.hairline },
  composer: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  input: {
    ...typography.bodyMd,
    lineHeight: undefined,
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    color: colors.ink,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  send: { backgroundColor: colors.charcoal },
})
