import { useRef } from 'react'
import { ActivityIndicator, ScrollView, ScrollViewInstance, StyleSheet, TextInput, View } from 'react-native'
import { MAX_CHAT_MESSAGE_LENGTH, useAssistantChat } from '@/hooks/useAssistantChat'
import { Chip, IconButton, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { colors, radius, space, typography } from '../ui/theme'

const WELCOME_MESSAGE =
  '안녕하세요. 두 분의 일정과 데이트를 돕는 우리사이 비서예요. 무엇이든 물어보세요.'

// /api/chat sees only the message text, so these must be answerable without calendar data.
const QUICK_PROMPTS = [
  '성수동 데이트 코스 추천',
  '비 오는 날 뭐 하면 좋을까?',
  '기념일 저녁 아이디어 알려줘',
]

export function ChatSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { messages, input, setInput, isTyping, send } = useAssistantChat(WELCOME_MESSAGE)
  const paddingBottom = useSheetBottomPadding(space.md)
  const listRef = useRef<ScrollViewInstance>(null)

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="우리사이 비서"
      subtitle="일정과 데이트를 돕는 대화"
      heightRatio={0.88}
    >
      <ScrollView
        ref={listRef}
        style={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          style={styles.prompts}
          contentContainerStyle={styles.promptsContent}
        >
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
        </ScrollView>

        <View style={styles.messages}>
          {messages.map((message) =>
            message.senderId ? (
              <View key={message.id} style={styles.mine}>
                <Txt color={colors.onPrimary}>{message.content}</Txt>
              </View>
            ) : (
              <View key={message.id} style={[styles.assistant, message.isError && styles.error]}>
                <Txt variant="labelSm" color={colors.inkSoft}>
                  우리사이 비서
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
      </ScrollView>

      <View style={[styles.footer, { paddingBottom }]}>
        <TextInput
          accessibilityLabel="질문 입력"
          placeholder="무엇이든 물어보세요"
          placeholderTextColor={colors.outline}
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
          onPress={() => void send()}
          style={[styles.send, (!input.trim() || isTyping) && styles.sendIdle]}
        />
      </View>
    </Sheet>
  )
}

const bubble = { borderRadius: radius.lg, paddingHorizontal: space.lg } as const

const styles = StyleSheet.create({
  body: { flex: 1 },
  content: { gap: space.lg, padding: space.xl, paddingTop: space.lg },
  prompts: { marginHorizontal: -space.xl, flexGrow: 0 },
  promptsContent: { gap: space.sm, paddingHorizontal: space.xl },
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
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  input: {
    ...typography.bodyMd,
    lineHeight: undefined,
    flex: 1,
    minHeight: 40,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    color: colors.ink,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  send: { backgroundColor: colors.charcoal },
  sendIdle: { opacity: 0.45 },
})
