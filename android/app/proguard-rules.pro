# The Firefox engine brings its own rules. These are Yard's additions.
# Readable line numbers in crash reports (Play turns them back into names
# with the mapping file inside the bundle).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
# The engine's settings reader can use desktop Java classes Android doesn't have.
-dontwarn java.beans.**
