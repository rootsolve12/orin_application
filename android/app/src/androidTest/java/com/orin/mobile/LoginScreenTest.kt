package com.orin.mobile

import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performTextInput
import org.junit.Rule
import org.junit.Test

class LoginScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<MainActivity>()

    @Test
    fun signInRequiresBothFields() {
        val signIn = compose.onNodeWithText("Sign in")
        signIn.assertIsNotEnabled()
        compose.onNodeWithContentDescription("Email address").performTextInput("student@example.test")
        signIn.assertIsNotEnabled()
        compose.onNodeWithContentDescription("Account password").performTextInput("unused-fixture-password")
        signIn.assertIsEnabled()
    }
}
